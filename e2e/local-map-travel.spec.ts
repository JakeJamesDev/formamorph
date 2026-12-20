import { mkdirSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { openApp } from './app';

/**
 * Travel from the Local Map in a real browser: a real double click lands one travel, and the box under the pointer
 * stays the same one, because the camera holds. jsdom has no layout and no hit-testing, so only a browser can say.
 */

const FRAMES = '.scratch/frames';
const URL = '/#dev?view=gameViewer&tab=location&fixture=bundled-emberwatch';

test.beforeEach(({ page }) => { page.on('pageerror', (error) => console.error(error.message)); });

/** Opens Emberwatch with a model that answers every call, so the opening turn lands and travel is open. */
async function openGame(page: Page, theme: 'dark' | 'light' = 'dark') {
  await page.route('**/api/v0/models', (route) => route.fulfill({ status: 404 }));
  await page.route('**/v1/models', (route) => route.fulfill({ json: { data: [{ id: 'e2e-model' }] } }));
  await page.route('**/chat/completions', (route) => route.fulfill({
    contentType: 'text/event-stream',
    body: `data: ${JSON.stringify({ choices: [{ delta: { content: 'You look around.' }, finish_reason: null }] })}\n\ndata: [DONE]\n\n`,
  }));
  await openApp(page, {
    FORMAMORPH_endpointUrl: 'http://127.0.0.1:5190/v1/chat/completions',
    FORMAMORPH_thinkingMode: 'off', FORMAMORPH_choicesEnabled: false, FORMAMORPH_locationChangeEnabled: false,
    FORMAMORPH_memoryDigests: false, FORMAMORPH_aiClock: false, FORMAMORPH_theme: theme,
  }, { url: URL });
  // The opening turn lands first: its narration shows, then its passes end and Send returns.
  await expect(page.getByText('A guard at the gate looks up')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Stop generating' })).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Send' })).toBeVisible();
}

const mapOf = (page: Page) => page.locator('[data-local-map]');

/** The first box the player may travel to and can see whole. */
async function travelBox(page: Page): Promise<Locator> {
  const map = mapOf(page);
  await expect(map).toBeVisible({ timeout: 30_000 });
  await expect(map.getByRole('button').first()).toBeVisible();
  const mapBox = (await map.boundingBox())!;
  const boxes = await map.getByRole('button').all();
  for (const box of boxes) {
    if ((await box.getAttribute('aria-current')) || (await box.getAttribute('aria-disabled'))) continue;
    const rect = await box.boundingBox();
    if (rect && rect.x >= mapBox.x && rect.y >= mapBox.y && rect.x + rect.width <= mapBox.x + mapBox.width && rect.y + rect.height <= mapBox.y + mapBox.height) return box;
  }
  throw new Error('no place to travel to is in view');
}

const centerOf = async (locator: Locator) => {
  const rect = (await locator.boundingBox())!;
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
};

/** The name of the box under a point, from the page's own hit-testing. */
const nameAt = (page: Page, point: { x: number; y: number }) => page.evaluate(
  ({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label') ?? null,
  point,
);

const travels = (page: Page) => page.getByTestId('action-list-icon').count();

test.describe('Local Map travel', () => {
  test('a double click on a map box lands one travel, and the same box stays under the pointer', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the pointer is a desktop one');
    await page.setViewportSize({ width: 1600, height: 900 });
    await openGame(page);
    const box = await travelBox(page);
    const name = (await box.getAttribute('aria-label'))!;
    const at = await centerOf(box);
    const before = await travels(page);

    await page.mouse.dblclick(at.x, at.y);

    await expect.poll(() => travels(page)).toBe(before + 1);
    // Past the camera's glide, so a camera that moved would show another box here.
    await page.waitForTimeout(600);
    expect(await nameAt(page, at)).toBe(name);
    await expect(mapOf(page).getByRole('button', { name, exact: true })).toHaveAttribute('aria-current', 'location');
  });

  test('a double click on a list row lands one travel, and the same row stays under the pointer', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the pointer is a desktop one');
    await page.setViewportSize({ width: 1600, height: 900 });
    await openGame(page);
    await expect(mapOf(page)).toBeVisible({ timeout: 30_000 });
    const row = page.locator('li > button:not([aria-disabled]):not([aria-current])').first();
    await row.scrollIntoViewIfNeeded();
    const name = (await row.innerText()).trim();
    const at = await centerOf(row);
    const rowNames = () => page.locator('li > button').filter({ hasText: /\S/ }).allInnerTexts();
    const namesBefore = await rowNames();
    const before = await travels(page);

    await page.mouse.dblclick(at.x, at.y);

    await expect.poll(() => travels(page)).toBe(before + 1);
    const here = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('li')?.textContent?.trim(), at);
    expect(here).toBe(name);
    await expect(page.locator('li > button[aria-current="location"]')).toHaveText(name);
    expect(await rowNames()).toEqual(namesBefore);
  });

  test('a tap on a map box travels at 390 by 844', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'a touch layout');
    await page.setViewportSize({ width: 390, height: 844 });
    await openGame(page);
    await page.getByRole('tab', { name: 'Status' }).tap();
    const box = await travelBox(page);
    const before = await travels(page);
    await box.tap();
    await expect.poll(() => travels(page)).toBe(before + 1);
  });

  for (const theme of ['dark', 'light'] as const) {
    test(`frame: the tab after travel, camera held, ${theme}`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'the 1600 by 900 frame');
      await page.setViewportSize({ width: 1600, height: 900 });
      await openGame(page, theme);
      await page.evaluate((t) => document.documentElement.classList.toggle('dark', t === 'dark'), theme);
      const box = await travelBox(page);
      await box.click();
      await expect.poll(() => travels(page)).toBe(1);
      await page.waitForTimeout(600);
      await page.getByRole('status').first().waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});
      mkdirSync(FRAMES, { recursive: true });
      await page.screenshot({ path: `${FRAMES}/03-held-${theme}.png` });
    });
  }
});
