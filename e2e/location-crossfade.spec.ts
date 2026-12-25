import { mkdirSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './app';

/**
 * The location background's crossfade in a real browser. jsdom paints nothing, so each change is sampled once per
 * animation frame. Every place is one flat color, so a frame that shows anything but the two pictures stands out.
 */

const FRAMES = '.scratch/frames';
const ROOM = '1783535114538';
const art = (fill: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="${fill}"/></svg>`)}`;
const GREEN = art('#00c000');
const BLUE = art('#0000ff');
const RED = art('#ff0000');
const GOLD = art('#ffc000');
const NAMES: Record<string, string> = { [GREEN]: 'green', [BLUE]: 'blue', [RED]: 'red', [GOLD]: 'gold' };

test.beforeEach(({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one layout draws the background');
  page.on('pageerror', (error) => console.error(error.message));
});

/** Opens the White Room (green) with a Corridor (blue, then gold) and an Alcove (red). The Vent has no art. */
async function openRooms(page: Page, { settings = {}, scripts = [], router = 'NONE' }: {
  settings?: Record<string, unknown>; scripts?: object[]; router?: string;
} = {}) {
  const world = JSON.parse(readFileSync('src/lib/devFixtures/whiteRoomWorld.json', 'utf8'));
  const images: Record<string, string[]> = { [ROOM]: [GREEN], 'dev-corridor': [BLUE, GOLD], 'dev-alcove': [RED] };
  for (const place of world.locations) place.images = (images[place.id] ?? []).map((data) => ({ data }));
  world.scripts = scripts;
  await page.route('**/whiteRoomWorld.json*', (route) => route.fulfill({
    contentType: 'application/javascript', body: `export default ${JSON.stringify(world)}`,
  }));
  await page.route('**/api/v0/models', (route) => route.fulfill({ status: 404 }));
  await page.route('**/v1/models', (route) => route.fulfill({ json: { data: [{ id: 'e2e-model' }] } }));
  await page.route('**/chat/completions', (route) => {
    const text = JSON.stringify(route.request().postDataJSON().messages).includes('location router') ? router : 'You look around.';
    return route.fulfill({ contentType: 'text/event-stream', body:
      `data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: null }] })}\n\ndata: [DONE]\n\n` });
  });
  await sampleFrames(page);
  await openApp(page, {
    FORMAMORPH_endpointUrl: 'http://127.0.0.1:5190/v1/chat/completions',
    FORMAMORPH_thinkingMode: 'off', FORMAMORPH_choicesEnabled: false, FORMAMORPH_locationChangeEnabled: false,
    FORMAMORPH_memoryDigests: false, FORMAMORPH_aiClock: false, ...settings,
  }, { url: '/#dev?view=gameViewer&fixture=whiteRoom' });
  await expect(page.getByRole('button', { name: 'Send' })).toBeVisible();
}

/** One frame's backdrop layers, bottom first. An empty name is the theme color. */
interface Frame { duration: number | null; layers: { name: string; opacity: number }[] }

/** Records every frame from the first paint on. */
const sampleFrames = (page: Page) => page.addInitScript((names) => {
  const frames: Frame[] = [];
  (window as unknown as { backdropFrames: Frame[] }).backdropFrames = frames;
  const tick = () => {
    const elements = [...document.querySelectorAll<HTMLElement>('[data-testid="location-backdrop-image"]')];
    const layers = elements.map((el) => ({
      name: Object.entries(names).find(([data]) => el.style.backgroundImage.includes(data))?.[1] ?? '',
      opacity: Number(getComputedStyle(el).opacity),
    }));
    frames.push({ duration: (elements.at(-1)?.getAnimations()[0]?.effect?.getTiming().duration as number | undefined) ?? null, layers });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}, NAMES);

/** Drops what was recorded so far, so the next read holds one change only. */
const forget = (page: Page) => page.evaluate(() => { (window as unknown as { backdropFrames: Frame[] }).backdropFrames.length = 0; });
const newest = (page: Page) => page.evaluate(() => (window as unknown as { backdropFrames: Frame[] }).backdropFrames.at(-1)?.layers);
const recorded = (page: Page) => page.evaluate(() => (window as unknown as { backdropFrames: Frame[] }).backdropFrames.slice());

/** Waits until `name` is the one layer at rest, then returns the frames since `forget`. */
async function settledOn(page: Page, name: string): Promise<Frame[]> {
  await expect.poll(() => newest(page), { timeout: 20_000 }).toEqual([{ name, opacity: 1 }]);
  return recorded(page);
}

const moving = (frames: Frame[]) => frames.filter((frame) => frame.layers.length > 1);

/** `to` rose over a full-strength `from`, in every frame between them. */
function expectFade(frames: Frame[], from: string, to: string) {
  const fade = moving(frames);
  expect(fade.length).toBeGreaterThan(4);
  for (const { layers } of fade) {
    expect(layers.map((l) => l.name)).toEqual([from, to]);
    expect(layers[0].opacity).toBe(1);
  }
  const rise = fade.map((frame) => frame.layers[1].opacity);
  rise.forEach((opacity, i) => expect(opacity).toBeGreaterThanOrEqual(i ? rise[i - 1] : 0));
  expect(rise[0]).toBeLessThan(0.5);
  expect(rise.some((opacity) => opacity > 0.2 && opacity < 0.9)).toBe(true);
  // The animation's own length: frames on a busy machine come too late to time it.
  for (const frame of fade) if (frame.duration !== null) expect(frame.duration).toBe(600);
  expect(fade.some((frame) => frame.duration === 600)).toBe(true);
  // No frame without a full-strength picture: the theme color never shows.
  for (const { layers } of frames) expect(layers[0]).toMatchObject({ opacity: 1, name: expect.stringMatching(/./) });
}

async function travel(page: Page, place: string) {
  await page.getByRole('tab', { name: 'Location', exact: true }).click();
  await page.getByRole('button', { name: /^Current Location/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Change Location' });
  await dialog.getByRole('tab', { name: 'List' }).click();
  await forget(page);
  await dialog.getByRole('button', { name: new RegExp(`^${place}`) }).click();
}

const act = async (page: Page) => {
  await page.getByPlaceholder(/Type your action/).fill('I look around.');
  await forget(page);
  await page.getByRole('button', { name: 'Send' }).click();
};

test('the opening place appears with no fade', async ({ page }) => {
  await openRooms(page);
  const frames = await settledOn(page, 'green');
  expect(moving(frames)).toEqual([]);
});

test('travel and its undo fade', async ({ page }) => {
  await openRooms(page);
  await settledOn(page, 'green');
  await travel(page, 'Corridor');
  expectFade(await settledOn(page, 'blue'), 'green', 'blue');
  await forget(page);
  await page.getByTestId('action-list-tray').getByRole('button', { name: 'Undo', exact: true }).click();
  expectFade(await settledOn(page, 'green'), 'blue', 'green');
});

test('an AI move fades, and so does each page between the two places', async ({ page }) => {
  await openRooms(page, { router: 'Corridor', settings: { FORMAMORPH_locationChangeEnabled: true, FORMAMORPH_locationAutoApply: true } });
  await settledOn(page, 'green');
  await act(page);
  expectFade(await settledOn(page, 'blue'), 'green', 'blue');
  await expect(page.getByRole('button', { name: 'Send' })).toBeVisible();
  await forget(page);
  await page.getByRole('link', { name: 'Go to previous page' }).click();
  expectFade(await settledOn(page, 'green'), 'blue', 'green');
});

test('a script move fades', async ({ page }) => {
  await openRooms(page, { scripts: [{ id: 'move', timing: 'after', code: 'location.move("Corridor");' }] });
  await settledOn(page, 'green');
  await act(page);
  expectFade(await settledOn(page, 'blue'), 'green', 'blue');
});

test('stepping a place’s pictures fades', async ({ page }) => {
  await openRooms(page);
  await travel(page, 'Corridor');
  await settledOn(page, 'blue');
  await page.getByRole('button', { name: 'Hide UI' }).click();
  await forget(page);
  await page.getByRole('button', { name: 'Previous image' }).click();
  expectFade(await settledOn(page, 'gold'), 'blue', 'gold');
});

test('travel during a fade continues from what is on screen', async ({ page }) => {
  await openRooms(page);
  await settledOn(page, 'green');
  await travel(page, 'Corridor');
  // Undo inside the page, part-way up: a click sent from here can take longer than the fade.
  await page.waitForFunction(() => {
    const layers = [...document.querySelectorAll('[data-testid="location-backdrop-image"]')];
    const undo = document.querySelector<HTMLElement>('[data-testid="action-list-tray"] button[aria-label="Undo"]');
    if (layers.length !== 2 || !undo || Number(getComputedStyle(layers[1]).opacity) < 0.1) return false;
    undo.click();
    return true;
  });
  const frames = await settledOn(page, 'green');
  const three = frames.filter((frame) => frame.layers.length === 3);
  expect(three.length).toBeGreaterThan(0);
  for (const { layers } of three) expect(layers.map((l) => l.name)).toEqual(['green', 'blue', 'green']);
  // The half-faded picture stays on screen when the next one starts over it.
  expect(three[0].layers[1].opacity).toBeGreaterThan(0);
  for (const { layers } of frames) expect(layers[0].opacity).toBe(1);
});

test('a place with no art fades to the theme color and back', async ({ page }) => {
  await openRooms(page);
  await settledOn(page, 'green');
  await travel(page, 'Vent Crawl');
  await expect.poll(async () => (await newest(page))?.length).toBe(0);
  const out = moving(await recorded(page));
  expect(out.length).toBeGreaterThan(4);
  for (const { layers } of out) expect(layers.map((l) => l.name)).toEqual(['green', '']);
  await travel(page, 'Corridor');
  const back = (await settledOn(page, 'blue')).filter((frame) => frame.layers.some((l) => l.opacity < 1));
  expect(back.length).toBeGreaterThan(4);
});

test('reduced motion changes the picture at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openRooms(page);
  await settledOn(page, 'green');
  await travel(page, 'Corridor');
  const frames = await settledOn(page, 'blue');
  expect(moving(frames)).toEqual([]);
  expect(frames.every((frame) => frame.layers[0]?.opacity === 1)).toBe(true);
});

test('with the location background off, no picture is mounted or decoded', async ({ page }) => {
  await page.addInitScript(() => {
    const decoded: string[] = [];
    (window as unknown as { decodedArt: string[] }).decodedArt = decoded;
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function (this: HTMLImageElement) { decoded.push(this.src); return decode.call(this); };
  });
  await openRooms(page, { settings: { FORMAMORPH_locationBackground: false } });
  await travel(page, 'Corridor');
  await expect(page.getByTestId('action-list-tray')).toBeVisible();
  await page.waitForTimeout(800);
  expect((await recorded(page)).filter((frame) => frame.layers.length)).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { decodedArt: string[] }).decodedArt)).not.toContain(BLUE);
});

for (const theme of ['dark', 'light'] as const) {
  test(`halfway, the screen shows a blend of the two pictures, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await openRooms(page, { settings: { 'vite-ui-theme': theme, FORMAMORPH_backgroundOverlay: 0 } });
    await settledOn(page, 'green');
    await travel(page, 'Corridor');
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="location-backdrop-image"]').length === 2);
    // Holds the fade at its middle, so the picture is of a known moment.
    const opacity = await page.evaluate(() => {
      const top = [...document.querySelectorAll<HTMLElement>('[data-testid="location-backdrop-image"]')].at(-1)!;
      const [fade] = top.getAnimations();
      fade.pause();
      fade.currentTime = 300;
      return Number(getComputedStyle(top).opacity);
    });
    await expect(page.getByRole('dialog', { name: 'Change Location' })).toBeHidden();
    mkdirSync(FRAMES, { recursive: true });
    await page.screenshot({ path: `${FRAMES}/01-crossfade-${theme}.png` });
    await page.getByRole('button', { name: 'Hide UI' }).click();
    const shot = await page.screenshot();
    const [r, g, b] = await page.evaluate(async (data) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(bitmap, 0, 0);
      return [...ctx.getImageData(bitmap.width / 2, bitmap.height / 2, 1, 1).data];
    }, shot.toString('base64'));
    // Green at 192 under blue at `opacity`. Any theme color in the mix would shift one of the three.
    expect(Math.abs(r)).toBeLessThanOrEqual(6);
    expect(Math.abs(g - 192 * (1 - opacity))).toBeLessThanOrEqual(6);
    expect(Math.abs(b - 255 * opacity)).toBeLessThanOrEqual(6);
  });
}
