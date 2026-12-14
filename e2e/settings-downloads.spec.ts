import { expect, test, type Page } from '@playwright/test';
import { DOWNLOAD_SAMPLES, type DownloadSample } from '../src/lib/downloads/downloadSamples';
import { gotoDev, openApp } from './app';

// Settings › Data › Downloads. A row's line changes to progress, an error or a reason, and its button to Cancel,
// Retry or nothing. No control in the list or under it may move when that happens. Only a real layout shows that.
test.beforeEach(async ({ page }, { project }) => {
  await page.setViewportSize(project.name === 'mobile' ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

const list = (page: Page) => page.locator('[data-surface-target="settings.data#downloads"]');

const show = (page: Page, sample: DownloadSample) =>
  gotoDev(page, 'mainMenu', { modal: 'settings', tab: 'data', subtab: 'downloads', mode: 'advanced', fixture: `downloads-${sample}` });

/** Where each control of the tab is. Download, Cancel and Retry are one control, and the slot it stands in can be empty. */
const positions = (page: Page) => page.getByRole('tabpanel', { name: 'Data' }).evaluate((panel) => {
  const at = (element: Element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return [x, y, width, height].map((n) => Math.round(n * 10) / 10).join(' ');
  };
  const downloads = panel.querySelector('[data-surface-target="settings.data#downloads"]')!;
  const action = [...downloads.querySelectorAll('button')].find((button) => /^(Download|Cancel|Retry)$/.test(button.textContent ?? ''));
  return {
    action: action ? at(action) : null,
    rest: [...panel.querySelectorAll('button, [role=checkbox], [role=slider], h3')]
      // The text of a cut error is a button too, over its own line.
      .filter((control) => control !== action && !control.getAttribute('aria-label')?.startsWith('Download failed'))
      .map((control) => `${control.getAttribute('aria-label') ?? control.textContent ?? ''} ${at(control)}`),
  };
});

/** The positions once the dialog's zoom and the landing scroll are over. */
async function settledPositions(page: Page) {
  let last = await positions(page);
  await expect(async () => {
    const before = last;
    await page.waitForTimeout(200);
    last = await positions(page);
    expect(last).toEqual(before);
  }).toPass();
  return last;
}

test('no control moves between any two states', async ({ page }) => {
  await openApp(page);
  await show(page, 'absent');
  await expect(list(page).getByRole('button', { name: 'Download Character Mentions' })).toBeVisible();
  const before = await settledPositions(page);
  expect(before.action).not.toBeNull();
  expect(before.rest.length).toBeGreaterThan(5);
  const actions: Record<(typeof DOWNLOAD_SAMPLES)[number], string | null> = {
    absent: 'Download', preparing: 'Cancel', progress: 'Cancel', update: 'Cancel', ready: null, failed: 'Retry',
    longError: 'Retry', unsupported: 'Download', unsupportedWithFiles: 'Download',
  };
  for (const sample of DOWNLOAD_SAMPLES) {
    await show(page, sample);
    const name = actions[sample];
    const action = list(page).getByRole('button', { name: /^(Download|Cancel|Retry) Character Mentions/ });
    if (name) await expect(action, sample).toHaveText(name);
    else await expect(action, sample).toHaveCount(0);
    const now = await positions(page);
    expect(now.rest, sample).toEqual(before.rest);
    if (name) expect(now.action, sample).toBe(before.action);
  }
});

test('Download, Cancel and the end of a download keep the pointer on the same spot', async ({ page }) => {
  await openApp(page);
  await show(page, 'absent');
  const download = list(page).getByRole('button', { name: 'Download Character Mentions' });
  await expect(download).toBeVisible();
  const before = await settledPositions(page);
  await download.click();
  const cancel = list(page).getByRole('button', { name: 'Cancel Character Mentions Download' });
  await expect(cancel).toBeVisible();
  expect(await positions(page)).toEqual(before);
  // A second click on the same spot undoes the first.
  await cancel.click();
  await expect(download).toBeVisible();
  expect(await positions(page)).toEqual(before);
  await download.click();
  await expect(cancel).toHaveCount(0, { timeout: 15_000 });
  expect((await positions(page)).rest).toEqual(before.rest);
  // Nothing stands under the pointer once the download is in.
  const [x, y, width, height] = before.action!.split(' ').map(Number);
  const under = await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest('button')?.textContent ?? null, [x + width / 2, y + height / 2]);
  expect(under).toBeNull();
});

test('a long error is cut in its line and opens in full on hover, on focus and on a press', async ({ page }, { project }) => {
  await openApp(page);
  // A fresh profile adds the default worlds first, and the page answers no poll while it does.
  await page.getByText('Loaded default worlds').waitFor({ state: 'visible' });
  await show(page, 'longError');
  const error = list(page).getByRole('button', { name: /^Download failed: The connection/ });
  await expect(error).toBeVisible();
  await settledPositions(page);
  const full = page.getByText(/no Retry-After header from the server/);
  const shown = () => full.evaluateAll((nodes) => nodes.filter((node) => !node.closest('[data-surface-target]')).length);
  // The landing focuses the first control, which is the error.
  const retry = list(page).getByRole('button', { name: 'Retry Character Mentions Download' });
  await retry.focus();
  await expect.poll(shown).toBe(0);
  const touch = project.name === 'mobile';
  // A touch screen has no hover; the press below is its way to the text.
  if (!touch) {
    await error.hover();
    await expect.poll(shown, 'hover').toBe(1);
    await page.mouse.move(1, 1);
    await expect.poll(shown).toBe(0);
  }
  await retry.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(error).toBeFocused();
  await expect.poll(shown, 'focus').toBe(1);
  await (touch ? error.tap() : error.click());
  await expect(page.locator('[data-radix-popper-content-wrapper]').getByText(/no Retry-After header/)).toBeVisible();
});

test('the real row turns Character Mentions on, off with Cancel, and shows why a download failed', async ({ page }) => {
  let answer: (() => void) | undefined;
  const held = new Promise<void>((resolve) => { answer = resolve; });
  await page.route('**/coref-dev/manifest.json', async (route) => {
    await held;
    await route.fulfill({ status: 503, body: '' }).catch(() => {}); // a canceled request takes no answer
  });
  await openApp(page);
  await gotoDev(page, 'mainMenu', { modal: 'settings', tab: 'data', subtab: 'downloads', mode: 'simple' });
  const saved = () => page.evaluate(() => localStorage.getItem('FORMAMORPH_characterMentions'));
  const download = list(page).getByRole('button', { name: 'Download Character Mentions' });
  const cancel = list(page).getByRole('button', { name: 'Cancel Character Mentions Download' });
  await expect(download).toBeVisible();
  const before = await settledPositions(page);

  await download.click();
  await expect(cancel).toBeVisible();
  expect(await positions(page)).toEqual(before);
  expect(await saved()).toBe('true');
  await cancel.click();
  await expect(download).toBeVisible();
  expect(await saved()).toBe('false');

  await download.click();
  answer!();
  await expect(list(page).getByRole('button', { name: 'Retry Character Mentions Download' })).toBeVisible();
  await expect(list(page).getByText(/^Download failed: .*503/)).toBeVisible();
  expect(await positions(page)).toEqual(before);
  expect(await saved()).toBe('true');
});
