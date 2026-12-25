import { expect, type Locator, type Page } from '@playwright/test';
import { openApp } from './app';

/** Helpers the Local Map's browser specs share. */

const URL = '/#dev?view=gameViewer&tab=location&fixture=bundled-emberwatch';

/** Opens Emberwatch with a model that answers every call, so the opening turn lands and travel is open. */
export async function openGame(page: Page, theme: 'dark' | 'light' = 'dark') {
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

export const mapOf = (page: Page) => page.locator('[data-local-map]');

/** The first box the player may travel to and can see whole. */
export async function travelBox(page: Page): Promise<Locator> {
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

export const centerOf = async (locator: Locator) => {
  const rect = (await locator.boundingBox())!;
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
};

/** The name of the box under a point, from the page's own hit-testing. */
export const nameAt = (page: Page, point: { x: number; y: number }) => page.evaluate(
  ({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label') ?? null,
  point,
);

/** The travels listed in Since Last Turn. */
export const travels = (page: Page) => page.getByTestId('action-list-icon').count();
