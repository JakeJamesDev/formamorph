import { expect, test, type Page } from '@playwright/test';
import { gotoDev, openApp } from './app';

type Box = { x: number; y: number; width: number; height: number };

/** The three actions and every queue row, by name, with their boxes. */
async function boxes(page: Page): Promise<Record<string, Box>> {
  return page.evaluate(() => {
    const out: Record<string, Box> = {};
    const box = (element: Element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    };
    for (const action of document.querySelectorAll('[data-actions] [data-action]')) out[`action:${action.getAttribute('data-action')}`] = box(action);
    for (const row of document.querySelectorAll('[data-review-queue] [data-row]')) out[`row:${row.getAttribute('data-row')}`] = box(row);
    return out;
  });
}

/** The boxes once the dialog's opening motion has ended: two reads 300 ms apart agree, within ten tries. */
async function settledBoxes(page: Page): Promise<Record<string, Box>> {
  let last = await boxes(page);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await page.waitForTimeout(300);
    const next = await boxes(page);
    if (JSON.stringify(next) === JSON.stringify(last)) return next;
    last = next;
  }
  throw new Error('The review queue never stopped moving.');
}

const selectedRow = (page: Page) => page.locator('[data-review-queue] [data-row][aria-pressed="true"]').getAttribute('data-row');

test.describe('The review queue', () => {
  // The first load on a cold dev server seeds the default worlds before the menu settles.
  test.setTimeout(180_000);

  test('keeps the actions and every row in place across ten actions in a row', async ({ page }) => {
    test.skip(test.info().project.name !== 'desktop', 'Measured at 1280 wide.');
    await page.setViewportSize({ width: 1280, height: 800 });
    await openApp(page);
    await gotoDev(page, 'mainMenu', { modal: 'corrections', tab: 'review', fixture: 'corrections' });
    await page.locator('[data-review-queue] [data-row]').first().waitFor();

    const before = await settledBoxes(page);
    expect(Object.keys(before).filter((name) => name.startsWith('action:'))).toEqual(['action:decline', 'action:confirm', 'action:accept']);
    const rowCount = Object.keys(before).filter((name) => name.startsWith('row:')).length;
    expect(rowCount).toBeGreaterThanOrEqual(11);

    const order = await page.locator('[data-review-queue] [data-row]').evaluateAll((rows) => rows.map((row) => row.getAttribute('data-row')));
    for (let action = 0; action < 10; action += 1) {
      const row = await selectedRow(page);
      expect(row).toBe(order[action]);
      if (action % 3 === 1) {
        await page.locator('[data-reasons] button').first().click();
        await page.locator('[data-action="decline"]').click();
      } else {
        await page.locator('[data-action="accept"]').click();
      }
      await expect(page.locator(`[data-review-queue] [data-row="${row}"]`)).toHaveAttribute('data-handled', /accepted|declined/);
      await expect.poll(() => selectedRow(page)).toBe(order[action + 1]);
      expect(await boxes(page)).toEqual(before);
    }
  });

  for (const width of [1280, 390]) {
    for (const theme of ['light', 'dark'] as const) {
      test(`frame at ${width} in the ${theme} theme`, async ({ page }) => {
        test.skip(!process.env.REVIEW_FRAMES || test.info().project.name !== 'desktop', 'Frames on request only.');
        await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
        await openApp(page, { 'vite-ui-theme': theme });
        await gotoDev(page, 'mainMenu', { modal: 'corrections', tab: 'review', fixture: 'corrections' });
        await page.locator('[data-review-queue] [data-row]').first().waitFor();
        // On mobile the pane opens over the list from a row.
        if (width === 390) await page.locator('[data-review-queue] [data-row]').first().click();
        // One handled row, so the frame shows its mark.
        await page.locator('[data-action="accept"]').click();
        await expect(page.locator('[data-review-queue] [data-row][data-handled]')).toHaveCount(1);
        await page.waitForTimeout(600);
        if (width === 390) {
          await page.screenshot({ path: `.scratch/frames/review-detail-${theme}-${width}.png` });
          await page.getByRole('button', { name: 'Back to Review' }).click();
          await page.waitForTimeout(600);
        }
        await page.screenshot({ path: `.scratch/frames/review-queue-${theme}-${width}.png` });
      });
    }
  }
});
