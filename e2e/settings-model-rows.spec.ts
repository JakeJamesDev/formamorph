import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoDev, openApp } from './app';

// Settings › Output, the rows that can download the on-device model. Their description changes to progress, then
// to an error or back, and no control may move when it does. Only a real layout shows that.
const MB = 1048576;
const ROWS = ['memorySummaries', 'limitMemories', 'memoryPriority', 'sceneRecall', 'semanticLore', 'characterDiaries', 'limitDiaryEntries', 'diaryPriority'];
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
    // A slider's place is its track. The thumb shows the value.
    const { x, y } = (control.matches('[role=slider]') ? control.closest('[aria-disabled]')! : control).getBoundingClientRect();
    return `${control.id || control.textContent} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }));

test('no control moves while a row shows the size, the progress, an error or nothing', async ({ page }) => {
  await openApp(page, {
    FORMAMORPH_memoryDigests: true, FORMAMORPH_limitMemories: true, FORMAMORPH_memoryPriority: 0.5, FORMAMORPH_semanticLore: true,
    FORMAMORPH_thinkingMode: 'staged', FORMAMORPH_characterDiaries: true, FORMAMORPH_diaryPriority: 0.5,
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

  // Diary Priority gives each reason it has no effect in the same line, and its row stays with Character Diaries off.
  const diaries = page.getByRole('checkbox', { name: 'Character Diaries' });
  const limit = page.getByRole('checkbox', { name: 'Limit Diary Entries' });
  const count = page.getByRole('spinbutton', { name: 'Limit Diary Entries' });
  // An action scrolls its control into view, so this comes before each baseline.
  const baseline = async (first: Locator, slider: string) => {
    await page.getByRole('slider', { name: slider }).scrollIntoViewIfNeeded();
    await first.scrollIntoViewIfNeeded();
    return controls(page);
  };
  let scrolled = await baseline(diaries, 'Diary Priority');
  const reason = async (text: string, act: () => Promise<void>, undo: () => Promise<void>, stays: (all: string[]) => string[] = (all) => all) => {
    await act();
    await expect(dialog.getByText(text).last()).toBeVisible();
    expect(stays(await controls(page)), text).toEqual(stays(scrolled));
    await undo();
    expect(await controls(page), `after ${text}`).toEqual(scrolled);
  };
  await reason('Every entry goes in while “Limit Diary Entries” is off', () => limit.click(), () => limit.click());
  await reason('A limit of 1 sends only the newest entry', () => count.fill('1'), () => count.fill('5'));
  await reason('Needs “Character Diaries”', () => diaries.click(), () => diaries.click());

  // Limit Memories and Memory Priority do the same.
  const summaries = page.getByRole('checkbox', { name: 'Memory Summaries' });
  const memoryLimit = page.getByRole('checkbox', { name: 'Limit Memories' });
  const memoryCount = page.getByRole('spinbutton', { name: 'Limit Memories' });
  scrolled = await baseline(summaries, 'Memory Priority');
  await reason('Newest 50%', () => memoryLimit.click(), () => memoryLimit.click());
  await reason('A limit of 3 sends only the opening and the newest two', () => memoryCount.fill('3'), () => memoryCount.fill('12'));
  // Time in Memory goes with Memory Summaries, so only the rows through Scene Recall stay.
  await reason('Needs “Memory Summaries”', () => summaries.click(), () => summaries.click(),
    (all) => all.slice(0, all.findIndex((control) => control.startsWith('sceneRecall ')) + 1));
});
