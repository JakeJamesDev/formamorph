import { expect, test, type Page } from '@playwright/test';
import { gotoDev, openApp } from './app';

// Settings › Output, the rows that can download the on-device model. Their description changes to progress, then
// to an error or back, and no control may move when it does. Only a real layout shows that.
const MB = 1048576;
const ROWS = ['memorySummaries', 'semanticMemory', 'sceneRecall', 'semanticLore', 'characterDiaries', 'relevantEntries'];
const STATES = {
  preparing: { downloading: true, rows: ROWS },
  progress: { downloading: true, progress: { loaded: 9 * MB, total: 23 * MB }, rows: ROWS },
  error: { error: 'Failed to fetch', rows: ROWS },
  'long error': { error: `Could not download ${'https://models.example/a-long-path/'.repeat(5)}`, rows: ROWS },
  done: { ready: true },
};

/** Gives the shared download state the app renders from. The states themselves are unit-tested. */
const show = (page: Page, state: object) => page.evaluate(`import('/src/lib/embeddingModelState.ts')
  .then((m) => m.publishEmbeddingModelState({ ...m.IDLE_EMBEDDING_MODEL, ...${JSON.stringify(state)} }))`);

const controls = (page: Page) => page.getByRole('dialog').evaluate((dialog) =>
  [...dialog.querySelectorAll('[role=checkbox],[role=slider],input,h3')].map((control) => {
    const { x, y } = control.getBoundingClientRect();
    return `${control.id || control.textContent} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }));

test('no control moves while a row shows the size, the progress, an error or nothing', async ({ page }) => {
  await openApp(page, {
    FORMAMORPH_memoryDigests: true, FORMAMORPH_semanticMemory: true, FORMAMORPH_semanticLore: true,
    FORMAMORPH_thinkingMode: 'staged', FORMAMORPH_characterDiaries: true, FORMAMORPH_relevantDiaryEntries: 2,
  });
  await gotoDev(page, 'mainMenu', { modal: 'settings', tab: 'output', mode: 'advanced' });
  const dialog = page.getByRole('dialog');
  const size = dialog.getByText(/\(23 MB download\)/);
  await expect(size).toHaveCount(4);
  // The dialog opens with a zoom, and the endpoint check can add a row. The baseline waits for both.
  let before = await controls(page);
  await expect(async () => {
    const last = before;
    await page.waitForTimeout(300);
    before = await controls(page);
    expect(before).toEqual(last);
  }).toPass();

  for (const [name, state] of Object.entries(STATES)) {
    await show(page, state);
    await expect(size, name).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Retry' }), name).toHaveCount('error' in state ? ROWS.length : 0);
    expect(await controls(page), name).toEqual(before);
  }

  // Relevant Entries gives the reason it has no effect, in the same line.
  const limit = page.getByRole('checkbox', { name: 'Limit Newest Entries' });
  await limit.scrollIntoViewIfNeeded(); // a click scrolls, so the scroll comes before this baseline
  const scrolled = await controls(page);
  await limit.click();
  await expect(dialog.getByText('Adds nothing while Limit Newest Entries is off')).toBeVisible();
  expect(await controls(page), 'reason').toEqual(scrolled);
});
