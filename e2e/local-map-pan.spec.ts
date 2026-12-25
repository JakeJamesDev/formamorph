import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { centerOf, mapOf, openGame, travelBox, travels } from './localMap';

/**
 * Panning the Local Map in a real browser: a drag pans and never travels, the wheel and one finger keep scrolling
 * the panel, two fingers pan, the limits hold, and a re-anchor clears the pan. jsdom cannot drag or hit-test.
 */

const FRAMES = '.scratch/frames';

test.beforeEach(({ page }) => { page.on('pageerror', (error) => console.error(error.message)); });

/** The camera's translate and zoom, read off the map's own viewport element. */
const cameraOf = (page: Page) => page.evaluate(() => {
  const el = document.querySelector('[data-local-map] .react-flow__viewport');
  if (!el) return null;
  const m = new DOMMatrix(getComputedStyle(el).transform);
  return { x: m.e, y: m.f, zoom: m.a };
});
type Camera = NonNullable<Awaited<ReturnType<typeof cameraOf>>>;
const camera = async (page: Page): Promise<Camera> => (await cameraOf(page))!;
const apart = (a: Camera, b: Camera) => Math.hypot(a.x - b.x, a.y - b.y);

const recenterOf = (page: Page) => page.getByRole('button', { name: 'Recenter Map' });

/** A point in the map where nothing but the pane lies. */
async function emptySpot(page: Page): Promise<{ x: number; y: number }> {
  const map = (await mapOf(page).boundingBox())!;
  const spot = await page.evaluate(({ x, y, width, height }) => {
    for (let dy = 12; dy < height - 12; dy += 8) {
      for (let dx = 12; dx < width - 12; dx += 8) {
        const el = document.elementFromPoint(x + dx, y + dy);
        if (el?.classList.contains('react-flow__pane')) return { x: x + dx, y: y + dy };
      }
    }
    return null;
  }, map);
  if (!spot) throw new Error('the map has no empty space');
  return spot;
}

/** One mouse drag from a point by a distance, in steps so the map sees a real move. */
async function drag(page: Page, from: { x: number; y: number }, by: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 12 });
  await page.mouse.up();
}

const desktopOnly = (name: string) => test.skip(name !== 'desktop', 'the pointer is a desktop one');

test.describe('Local Map panning, mouse', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    desktopOnly(testInfo.project.name);
    await page.setViewportSize({ width: 1600, height: 900 });
    await openGame(page);
    await expect(mapOf(page)).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(500);
  });

  test('a drag pans the map and travels nowhere, also when it ends on a location', async ({ page }) => {
    const rows = () => page.locator('li > button').allInnerTexts();
    const rowsBefore = await rows();
    const home = await camera(page);
    const before = await travels(page);
    const start = await emptySpot(page);

    await drag(page, start, { x: 40, y: 15 });
    const panned = await camera(page);
    expect(apart(panned, home)).toBeGreaterThan(5);
    expect(panned.zoom).toBeCloseTo(home.zoom, 5);
    expect(await travels(page)).toBe(before);

    // The drag's release lands on a box the player may travel to.
    await recenterOf(page).click();
    await expect.poll(async () => apart(await camera(page), home)).toBeLessThan(1);
    await page.waitForTimeout(500);
    const box = await travelBox(page);
    const target = await centerOf(box);
    await drag(page, start, { x: target.x - start.x, y: target.y - start.y });
    expect(apart(await camera(page), home)).toBeGreaterThan(5);
    expect(await travels(page)).toBe(before);
    expect(await rows()).toEqual(rowsBefore);
  });

  test('a drag that starts and ends on the same location pans and does not travel', async ({ page }) => {
    const home = await camera(page);
    const before = await travels(page);
    const box = await travelBox(page);
    const rect = (await box.boundingBox())!;
    const from = { x: rect.x + 8, y: rect.y + rect.height / 2 };
    await drag(page, from, { x: Math.min(rect.width - 16, 30), y: 0 });
    expect(apart(await camera(page), home)).toBeGreaterThan(5);
    expect(await travels(page)).toBe(before);
  });

  test('a drag that leaves a location and returns to its start does not travel', async ({ page }) => {
    const before = await travels(page);
    const from = await centerOf(await travelBox(page));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + 20, { steps: 8 });
    await page.mouse.move(from.x + 1, from.y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    expect(await travels(page)).toBe(before);
  });

  test('a click right after a drag travels',async ({ page }) => {
    const start = await emptySpot(page);
    await drag(page, start, { x: 10, y: 6 });
    const box = await travelBox(page);
    const at = await centerOf(box);
    const before = await travels(page);
    await page.mouse.click(at.x, at.y);
    await expect.poll(() => travels(page)).toBe(before + 1);
  });

  test('the wheel scrolls the panel, and the map keeps its camera and zoom', async ({ page }) => {
    const home = await camera(page);
    const at = await centerOf(mapOf(page));
    await page.evaluate(() => {
      (window as unknown as { wheelPrevented: boolean[] }).wheelPrevented = [];
      window.addEventListener('wheel', (event) => (window as unknown as { wheelPrevented: boolean[] }).wheelPrevented.push(event.defaultPrevented));
    });
    await page.mouse.move(at.x, at.y);
    await page.mouse.wheel(0, 240);
    await page.waitForTimeout(300);
    expect(await camera(page)).toEqual(home);
    const prevented = await page.evaluate(() => (window as unknown as { wheelPrevented: boolean[] }).wheelPrevented);
    expect(prevented.length).toBeGreaterThan(0);
    expect(prevented.every((p) => !p)).toBe(true);
  });

  test('a pan stops half a view past the box around every location', async ({ page }) => {
    const map = (await mapOf(page).boundingBox())!;
    const start = await emptySpot(page);
    const reach = async (by: { x: number; y: number }) => {
      for (let i = 0; i < 12; i += 1) await drag(page, start, by);
      return page.evaluate(() => {
        const rects = [...document.querySelectorAll('[data-local-map] .react-flow__node')].map((n) => n.getBoundingClientRect());
        return {
          left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)),
          top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)),
        };
      });
    };
    // Far right and down: the box's left and top edges stop at the middle of the view.
    const toward = await reach({ x: 400, y: 160 });
    expect(toward.left).toBeCloseTo(map.x + map.width / 2, 0);
    expect(toward.top).toBeCloseTo(map.y + map.height / 2, 0);
    // Far left and up: its right and bottom edges stop there.
    const away = await reach({ x: -400, y: -160 });
    expect(away.right).toBeCloseTo(map.x + map.width / 2, 0);
    expect(away.bottom).toBeCloseTo(map.y + map.height / 2, 0);
  });

  test('Recenter is enabled after a pan, also at the player\'s place, and glides back', async ({ page }) => {
    await expect(recenterOf(page)).toBeDisabled();
    const home = await camera(page);
    await drag(page, await emptySpot(page), { x: 50, y: 20 });
    await expect(recenterOf(page)).toBeEnabled();
    await recenterOf(page).click();
    await expect.poll(async () => apart(await camera(page), home)).toBeLessThan(1);
    await expect(recenterOf(page)).toBeDisabled();
  });

  test('desktop shows a grab cursor over empty space, and a grabbing one during a drag', async ({ page }) => {
    const spot = await emptySpot(page);
    const cursorAt = () => page.evaluate(({ x, y }) => getComputedStyle(document.elementFromPoint(x, y)!).cursor, spot);
    await page.mouse.move(spot.x, spot.y);
    expect(await cursorAt()).toBe('grab');
    await page.mouse.down();
    await page.mouse.move(spot.x + 20, spot.y + 5, { steps: 6 });
    expect(await cursorAt()).toBe('grabbing');
    await page.mouse.up();
  });

  test('a turn that lands mid-drag waits for the release, then glides back', async ({ page }) => {
    const home = await camera(page);
    const spot = await emptySpot(page);
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.down();
    await page.mouse.move(spot.x + 45, spot.y + 15, { steps: 8 });
    const held = await camera(page);
    expect(apart(held, home)).toBeGreaterThan(5);

    const send = page.getByPlaceholder(/Type your action/);
    await send.fill('I look around the gate.');
    await send.press('Enter');
    await expect(page.getByText('You look around.').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'Send' })).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(600);
    expect(apart(await camera(page), held)).toBeLessThan(1);

    await page.mouse.up();
    await expect.poll(async () => apart(await camera(page), home)).toBeLessThan(1);
    await expect(recenterOf(page)).toBeDisabled();
  });

  test('a past turn pans, and paging to another turn clears the pan', async ({ page }) => {
    const send = page.getByPlaceholder(/Type your action/);
    await send.fill('I look around the gate.');
    await send.press('Enter');
    await expect(page.getByRole('button', { name: 'Send' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('link', { name: 'Go to previous page' })).toBeVisible();

    await page.getByRole('link', { name: 'Go to previous page' }).click();
    await page.waitForTimeout(600);
    const home = await camera(page);
    await drag(page, await emptySpot(page), { x: 50, y: 20 });
    expect(apart(await camera(page), home)).toBeGreaterThan(5);
    await expect(recenterOf(page)).toBeEnabled();

    await page.getByRole('link', { name: 'Go to next page' }).click();
    await expect(recenterOf(page)).toBeDisabled();
  });

  for (const theme of ['dark', 'light'] as const) {
    test(`frame: the map panned away with Recenter enabled, ${theme}`, async ({ page }) => {
      await page.evaluate((t) => document.documentElement.classList.toggle('dark', t === 'dark'), theme);
      await drag(page, await emptySpot(page), { x: 90, y: 30 });
      await expect(recenterOf(page)).toBeEnabled();
      mkdirSync(FRAMES, { recursive: true });
      await page.screenshot({ path: `${FRAMES}/04-panned-${theme}.png` });
    });
  }
});

test.describe('Local Map, every mouse button and list travel', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    desktopOnly(testInfo.project.name);
    await page.setViewportSize({ width: 1600, height: 900 });
    await openGame(page);
    await expect(mapOf(page)).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(500);
  });

  const buttons = ['right', 'middle'] as const;

  /** Records whether each press and context menu over the map was canceled, as the page sees it after its own handlers. */
  const watchCancels = (page: Page) => page.evaluate(() => {
    const seen = { menus: [] as boolean[], downs: [] as { button: number; prevented: boolean }[] };
    (window as unknown as { cancels: typeof seen }).cancels = seen;
    window.addEventListener('contextmenu', (e) => seen.menus.push(e.defaultPrevented));
    window.addEventListener('mousedown', (e) => seen.downs.push({ button: e.button, prevented: e.defaultPrevented }));
  });
  const cancels = (page: Page) => page.evaluate(
    () => (window as unknown as { cancels: { menus: boolean[]; downs: { button: number; prevented: boolean }[] } }).cancels,
  );

  for (const button of buttons) {
    test(`a ${button} drag pans the map, and a ${button} press on a location never travels`, async ({ page }) => {
      const home = await camera(page);
      const before = await travels(page);
      const start = await emptySpot(page);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down({ button });
      await page.mouse.move(start.x + 40, start.y + 15, { steps: 12 });
      await page.mouse.up({ button });
      expect(apart(await camera(page), home)).toBeGreaterThan(5);
      await expect(recenterOf(page)).toBeEnabled();

      await recenterOf(page).click();
      await expect.poll(async () => apart(await camera(page), home)).toBeLessThan(1);
      await page.waitForTimeout(500);
      const at = await centerOf(await travelBox(page));
      await page.mouse.move(at.x, at.y);
      await page.mouse.down({ button });
      await page.mouse.up({ button });
      await page.mouse.move(at.x, at.y);
      await page.mouse.down({ button });
      await page.mouse.move(at.x + 12, at.y + 4, { steps: 6 });
      await page.mouse.up({ button });
      await page.waitForTimeout(300);
      expect(await travels(page)).toBe(before);
    });
  }

  test('no context menu opens over the map and no press but the left one is left uncancelled, moving or not', async ({ page }) => {
    await watchCancels(page);
    const start = await emptySpot(page);
    const onBox = await centerOf(await travelBox(page));
    for (const button of buttons) {
      for (const at of [start, onBox]) {
        await page.mouse.move(at.x, at.y);
        await page.mouse.click(at.x, at.y, { button });
        await page.mouse.down({ button });
        await page.mouse.move(at.x + 20, at.y + 6, { steps: 4 });
        await page.mouse.up({ button });
      }
    }
    const seen = await cancels(page);
    expect(seen.menus.length).toBeGreaterThan(0);
    expect(seen.menus.every(Boolean)).toBe(true);
    const others = seen.downs.filter((d) => d.button !== 0);
    expect(others.length).toBeGreaterThan(0);
    expect(others.every((d) => d.prevented)).toBe(true);
  });

  test('a right drag let go over the panel opens no context menu, and a right click on the panel after it does', async ({ page }) => {
    await watchCancels(page);
    const start = await emptySpot(page);
    const map = (await mapOf(page).boundingBox())!;
    const outside = { x: start.x, y: map.y + map.height + 60 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(outside.x, outside.y, { steps: 12 });
    await page.mouse.up({ button: 'right' });
    await page.mouse.click(outside.x, outside.y, { button: 'right' });
    const seen = await cancels(page);
    expect(seen.menus).toEqual([true, false]);
  });

  test('a drag with two buttons pressed ends only when both are up, and the map never sticks to the pointer', async ({ page }) => {
    const start = await emptySpot(page);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(start.x + 20, start.y, { steps: 6 });
    await page.mouse.down({ button: 'left' });
    await page.mouse.up({ button: 'right' });
    const held = await camera(page);
    await page.mouse.move(start.x + 50, start.y + 10, { steps: 6 });
    expect(apart(await camera(page), held)).toBeGreaterThan(5);
    await page.mouse.up({ button: 'left' });
    const done = await camera(page);
    await page.mouse.move(start.x + 90, start.y + 20, { steps: 6 });
    expect(apart(await camera(page), done)).toBeLessThan(1);
  });

  test('a list click glides the map to the new place while the rows stay put', async ({ page }) => {
    const rows = page.locator('li > button').filter({ hasText: /\S/ });
    const rowsBefore = await rows.allInnerTexts();
    const home = await camera(page);
    const before = await travels(page);
    const row = rows.and(page.locator(':not([aria-current])')).first();
    await row.click();
    await expect.poll(() => travels(page)).toBe(before + 1);
    await expect.poll(async () => apart(await camera(page), home)).toBeGreaterThan(5);
    expect(await rows.allInnerTexts()).toEqual(rowsBefore);
    await expect(recenterOf(page)).toBeEnabled();
    await recenterOf(page).click();
    await expect.poll(async () => (await rows.allInnerTexts()).join('|')).not.toBe(rowsBefore.join('|'));
  });
});

test.describe('Local Map panning, touch at 390 by 844', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'a touch layout');
    await page.setViewportSize({ width: 390, height: 844 });
    await openGame(page);
    await page.getByRole('tab', { name: 'Status' }).tap();
    await expect(mapOf(page)).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(500);
  });

  /** The scroller the map sits in, read as its scroll offset. */
  const scrollOf = (page: Page) => page.evaluate(() => {
    let el: HTMLElement | null = document.querySelector('[data-local-map]');
    while (el) {
      const overflow = getComputedStyle(el).overflowY;
      if ((overflow === 'auto' || overflow === 'scroll') && el.scrollHeight > el.clientHeight + 1) return el.scrollTop;
      el = el.parentElement;
    }
    return null;
  });

  /** One gesture: the fingers start apart at `from`, and the whole group moves by `by` in steps. */
  async function gesture(page: Page, from: { x: number; y: number }[], by: { x: number; y: number }) {
    const cdp = await page.context().newCDPSession(page);
    const at = (t: number) => from.map((p) => ({ x: p.x + by.x * t, y: p.y + by.y * t }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
    for (let step = 1; step <= 10; step += 1) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(step / 10) });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  }

  test('two fingers pan the map and never zoom it', async ({ page }) => {
    const home = await camera(page);
    const map = (await mapOf(page).boundingBox())!;
    const mid = { x: map.x + map.width / 2, y: map.y + map.height / 2 };
    const scrollBefore = await scrollOf(page);
    await gesture(page, [{ x: mid.x - 40, y: mid.y }, { x: mid.x + 40, y: mid.y }], { x: 50, y: 30 });
    const panned = await camera(page);
    expect(apart(panned, home)).toBeGreaterThan(5);
    expect(panned.zoom).toBeCloseTo(home.zoom, 5);
    expect(await scrollOf(page)).toBe(scrollBefore);
    await expect(recenterOf(page)).toBeEnabled();
  });

  test('two fingers moving apart never zoom the map', async ({ page }) => {
    const home = await camera(page);
    const map = (await mapOf(page).boundingBox())!;
    const mid = { x: map.x + map.width / 2, y: map.y + map.height / 2 };
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mid.x - 20, y: mid.y }, { x: mid.x + 20, y: mid.y }] });
    for (let step = 1; step <= 10; step += 1) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ x: mid.x - 20 - step * 8, y: mid.y }, { x: mid.x + 20 + step * 8, y: mid.y }],
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    expect((await camera(page)).zoom).toBeCloseTo(home.zoom, 5);
  });

  test('one finger scrolls the tab and leaves the map where it is', async ({ page }) => {
    const home = await camera(page);
    const map = (await mapOf(page).boundingBox())!;
    const mid = { x: map.x + map.width / 2, y: map.y + map.height / 2 };
    const scrollBefore = await scrollOf(page);
    expect(scrollBefore).not.toBeNull();
    await gesture(page, [mid], { x: 0, y: -160 });
    await expect.poll(() => scrollOf(page)).toBeGreaterThan(scrollBefore!);
    expect(await camera(page)).toEqual(home);
  });
});
