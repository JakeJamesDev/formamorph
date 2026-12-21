import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openApp } from './app';

/**
 * The Action List tray's height limit and scroll position. jsdom has no layout, so only a browser can show
 * where the rows sit.
 */

const ROWS = 10;
const KEYBOARD_HEIGHT = 420;

/** Opens the White Room in Pages with a saved list of `count` travel rows, newest "Place <count>". */
async function openWithList(page: Page, count = ROWS): Promise<{ fail: boolean }> {
  const save = JSON.parse(readFileSync('src/lib/devFixtures/whiteRoomSave.json', 'utf8'));
  // Undo restores a snapshot, which holds the state under its current names.
  const state = { ...save.currentState, globalStats: save.currentState.playerStats, globalTraits: save.currentState.playerTraits.map((trait: object) => ({ ...trait, modifiers: [] })) };
  save.actionList = Array.from({ length: count }, (_, i) => ({
    id: `row-${i + 1}`,
    facts: { kind: 'travel', from: null, to: { id: `place-${i + 1}`, name: `Place ${i + 1}` } },
    count: 1,
    hidden: false,
    snapshots: [{ state, persona: null }],
  }));
  await page.route('**/whiteRoomSave.json*', (route) => route.fulfill({
    contentType: 'application/javascript', body: `export default ${JSON.stringify(save)}`,
  }));
  const endpoint = { fail: false };
  await page.route('**/api/v0/models', (route) => route.fulfill({ status: 404 }));
  await page.route('**/v1/models', (route) => route.fulfill({ json: { data: [{ id: 'e2e-model' }] } }));
  await page.route('**/chat/completions', (route) => (endpoint.fail
    ? route.fulfill({ status: 400, json: { error: { message: 'e2e failure' } } })
    : route.fulfill({ contentType: 'text/event-stream', body:
      `data: ${JSON.stringify({ choices: [{ delta: { content: 'The seam glows.' }, finish_reason: null }] })}\n\ndata: [DONE]\n\n` })));
  await openApp(page, {
    FORMAMORPH_endpointUrl: 'http://127.0.0.1:5190/v1/chat/completions',
    FORMAMORPH_narrationLayout: 'pages', FORMAMORPH_thinkingMode: 'off', FORMAMORPH_choicesEnabled: false,
    FORMAMORPH_locationChangeEnabled: false, FORMAMORPH_memoryDigests: false, FORMAMORPH_aiClock: false,
  }, { url: '/#dev?view=gameViewer&fixture=whiteRoom' });
  return endpoint;
}

const tray = (page: Page) => page.getByTestId('action-list-tray');
const rows = (page: Page) => tray(page).getByRole('listitem');
const scroller = (page: Page) => tray(page).locator('[data-radix-scroll-area-viewport]');
const header = (page: Page) => tray(page).locator('button[aria-controls]');

/** A layout read can stall for seconds on a loaded machine. */
const SETTLE = { timeout: 20_000 };

/** The rows' area is `limit` tall, and the newest row ends at its bottom edge. */
async function expectLimitAndNewest(page: Page, limit: number) {
  await expect.poll(async () => (await scroller(page).boundingBox())?.height, SETTLE).toBeCloseTo(limit, 0);
  await expectNewestAtBottom(page);
  await expect(header(page)).toBeInViewport({ ratio: 1 });
}

async function expectNewestAtBottom(page: Page) {
  await expect.poll(async () => {
    const [area, row] = await Promise.all([scroller(page).boundingBox(), rows(page).last().boundingBox()]);
    return area && row ? Math.abs(area.y + area.height - (row.y + row.height)) : Infinity;
  }, SETTLE).toBeLessThan(1);
}

const scrollTop = (page: Page) => scroller(page).evaluate((el) => el.scrollTop);

/** Wheels the rows up by `delta` px, as a player would, and returns where they stop. */
async function wheelUp(page: Page, delta: number): Promise<number> {
  const from = await scrollTop(page);
  await scroller(page).hover();
  await page.mouse.wheel(0, -delta);
  await expect.poll(() => scrollTop(page), SETTLE).toBe(Math.max(0, from - delta));
  return scrollTop(page);
}

const fiveRows = async (page: Page) => (await rows(page).first().boundingBox())!.height * 5;

test('the rows stop at five, or a third of a short app, with the newest in view', async ({ page }) => {
  await openWithList(page);
  await expect(rows(page)).toHaveCount(ROWS);
  const full = page.viewportSize()!;
  const five = await fiveRows(page);
  expect(five).toBeLessThan(full.height / 3);
  await expectLimitAndNewest(page, five);

  // The height an open keyboard leaves: the list is already on screen and only its area shrinks.
  await page.setViewportSize({ width: full.width, height: KEYBOARD_HEIGHT });
  await expectLimitAndNewest(page, KEYBOARD_HEIGHT / 3);
  await page.setViewportSize(full);
  await expectLimitAndNewest(page, five);
});

test('a list that loads into a short app shows its newest row', async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: KEYBOARD_HEIGHT });
  await openWithList(page);
  await expectLimitAndNewest(page, KEYBOARD_HEIGHT / 3);
});

test('repeated clicks at one point undo row after row, over the limit and under it', async ({ page }) => {
  await openWithList(page);
  await expectNewestAtBottom(page);
  const undo = tray(page).getByRole('button', { name: 'Undo' });
  const box = (await undo.boundingBox())!;
  for (let left = ROWS - 1; left >= 1; left--) {
    await expect(undo).toBeEnabled();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(rows(page)).toHaveCount(left);
    await expect(rows(page).last()).toContainText(`Place ${left}`);
  }
});

test('hiding and showing a row leave the list where it is', async ({ page }) => {
  await openWithList(page);
  await expectNewestAtBottom(page);
  const at = await wheelUp(page, 96);
  const row = rows(page).nth(3);
  await row.getByRole('button', { name: 'Hide from the AI' }).click();
  await expect(row).toContainText('Only You');
  expect(await scrollTop(page)).toBe(at);
  await row.getByRole('button', { name: 'Tell the AI' }).click();
  await expect(row).not.toContainText('Only You');
  expect(await scrollTop(page)).toBe(at);
});

test('a new row and a changed newest row come into view', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'The stat editor sits beside the tray only on desktop');
  await openWithList(page);
  await expectNewestAtBottom(page);
  await page.getByRole('button', { name: 'Edit Stats' }).click();

  const edit = async (stat: string, value: string) => {
    const field = page.getByRole('spinbutton', { name: stat });
    await field.fill(value);
    await field.blur();
  };
  const scrollUp = () => wheelUp(page, 1000);

  await scrollUp();
  await edit('Coin', '10');
  await expect(rows(page)).toHaveCount(ROWS + 1);
  await expectNewestAtBottom(page);

  await scrollUp();
  await edit('Coin', '20');
  await expect(rows(page).last()).toContainText('20');
  await expect(rows(page)).toHaveCount(ROWS + 1);
  await expectNewestAtBottom(page);
});

test('the list a failed turn gives back, and the one Regenerate reopens, show their newest row', async ({ page }) => {
  const endpoint = await openWithList(page);
  const send = page.getByRole('button', { name: 'Send' });

  endpoint.fail = true;
  await send.click();
  await expect(page.getByText('Failed to process AI request')).toBeVisible();
  await expect(rows(page)).toHaveCount(ROWS);
  await expectNewestAtBottom(page);

  endpoint.fail = false;
  await send.click();
  await expect(tray(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Regenerate Narration' }).click();
  await expect(rows(page)).toHaveCount(ROWS);
  await expectNewestAtBottom(page);
});
