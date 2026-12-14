import { expect, test, type Page } from '@playwright/test';
import { gotoDev, openApp } from './app';

// The circle is beside other buttons and comes and goes while the player does something else, so none of those
// buttons may move. Its popover may not move a row either. Only a real layout shows that.
const isMobile = () => test.info().project.name === 'mobile';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(isMobile() ? { width: 390, height: 844 } : { width: 1280, height: 800 });
  await page.route('**/api/v0/models', (route) => route.fulfill({ status: 404 }));
  await page.route('**/v1/models', (route) => route.fulfill({ json: { data: [{ id: 'e2e-model' }] } }));
});

type Place = 'mainMenu' | 'gameViewer';

const circle = (page: Page) => page.getByRole('button', { name: /^Downloads/ });
const more = (page: Page) => page.getByRole('button', { name: /^More Actions/ });
const popover = (page: Page) => page.getByRole('dialog', { name: 'Downloads' });
const list = (page: Page) => page.locator('[data-surface-target="settings.data#downloads"]');

const show = (page: Page, place: Place, downloads: string) =>
  gotoDev(page, place, { downloads, ...(place === 'gameViewer' && { fixture: 'whiteRoom' }) });

/** The place, once nothing else arrives in it. */
async function open(page: Page, place: Place, extra: Record<string, unknown> = {}) {
  await openApp(page, extra);
  await page.getByText('Loaded default worlds').waitFor({ state: 'visible' });
  await show(page, place, 'absent');
  await (place === 'gameViewer' ? more(page) : page.locator('footer')).waitFor();
  await settled(page);
}

/** The place of every button and of the story, without the circle, its popover, and the toasts, which go by themselves. */
const positions = (page: Page) => page.evaluate(() => {
  const at = (element: Element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return [x, y, width, height].map((n) => Math.round(n * 10) / 10).join(' ');
  };
  const name = (element: Element) => (element.getAttribute('aria-label') ?? element.textContent ?? '').replace(/ \(Downloads.*\)$/, '');
  return [...document.querySelectorAll('button, textarea, footer a, [role=tab]')]
    .filter((element) => !/^Downloads/.test(name(element)) && !element.closest('[data-radix-popper-content-wrapper], .Toastify') && at(element) !== '0 0 0 0')
    .map((element) => `${name(element)} ${at(element)}`);
});

async function settled(page: Page) {
  let last = await positions(page);
  await expect(async () => {
    const before = last;
    await page.waitForTimeout(300);
    last = await positions(page);
    expect(last).toEqual(before);
  }).toPass();
  return last;
}

/** The box of each control in the open popover, and of the circle under it. */
const popoverBoxes = async (page: Page) => {
  const boxes: Record<string, unknown> = { circle: await circle(page).boundingBox() };
  for (const name of ['Character Mentions', 'Linked Images']) boxes[name] = await popover(page).getByRole('group', { name }).boundingBox();
  boxes.manage = await popover(page).getByRole('button', { name: 'Manage Downloads' }).boundingBox();
  return boxes;
};

for (const place of ['mainMenu', 'gameViewer'] as const) {
  test(`no button moves before, during or after a download in ${place}`, async ({ page }) => {
    test.setTimeout(60_000); // six states, one of them a whole download, and the first test also waits for a cold server
    await open(page, place);
    const before = await positions(page);
    expect(before.length).toBeGreaterThan(place === 'gameViewer' ? 3 : 5);
    const ring = page.locator('[data-download-ring]');
    await expect(ring).toHaveCount(0);
    for (const [sample, rings] of [['preparing', 1], ['two', 1], ['failed', 0], ['failedBeside', 1], ['ready', 0]] as const) {
      await show(page, place, sample);
      await expect(ring, sample).toHaveCount(rings);
      await expect(page.locator('[data-download-failed]'), sample).toHaveCount(sample.startsWith('failed') ? 1 : 0);
      expect(await positions(page), sample).toEqual(before);
    }
    // One that comes, runs and ends without a route change in between.
    await show(page, place, 'ending');
    await expect(ring).toHaveCount(1);
    expect(await positions(page)).toEqual(before);
    await expect(ring).toHaveCount(0, { timeout: 15_000 });
    expect(await positions(page)).toEqual(before);
  });

  test(`no popover row moves when a download ends in ${place}`, async ({ page }) => {
    test.skip(place === 'gameViewer' && isMobile(), 'A mobile game has no circle');
    await open(page, place);
    const before = await positions(page);
    await show(page, place, 'ending');
    await circle(page).click();
    await expect(popover(page).getByRole('button', { name: /^Cancel/ })).toHaveCount(2);
    await page.waitForTimeout(400); // the popover's zoom
    const running = await popoverBoxes(page);
    expect(Object.values(running)).not.toContain(null);
    await expect(popover(page).getByText('Done')).toHaveCount(1, { timeout: 5_000 });
    expect(await popoverBoxes(page)).toEqual(running);
    await expect(popover(page).getByText('Done')).toHaveCount(2, { timeout: 15_000 });
    expect(await popoverBoxes(page)).toEqual(running);
    expect(await positions(page)).toEqual(before);
    // The circle waits for its popover.
    await page.keyboard.press('Escape');
    await expect(circle(page)).toHaveCount(0);
    expect(await positions(page)).toEqual(before);
  });

  test(`Manage Downloads opens the list in Settings from ${place}`, async ({ page }) => {
    await open(page, place);
    await show(page, place, 'failed');
    if (place === 'gameViewer' && isMobile()) {
      await more(page).click();
      await page.getByRole('button', { name: 'Downloads', exact: true }).click();
    } else {
      await circle(page).click();
      await popover(page).getByRole('button', { name: 'Manage Downloads' }).click();
    }
    await expect(list(page)).toBeInViewport();
    // The failure is seen, and the list still has it.
    await expect(page.locator('[data-download-failed]')).toHaveCount(0);
    await expect(list(page).getByRole('button', { name: 'Retry Character Mentions Download' })).toBeVisible();
  });
}

test('the popover row of an update is as tall as the row of any other download', async ({ page }) => {
  await open(page, 'mainMenu');
  const rowIn = async (sample: string) => {
    await show(page, 'mainMenu', sample);
    await circle(page).click();
    const row = popover(page).getByRole('group', { name: 'Character Mentions' });
    await expect(row.getByText('Updating to a new version')).toHaveCount(sample === 'update' ? 1 : 0);
    await page.waitForTimeout(400); // the popover's zoom
    const boxes = [await row.boundingBox(), await row.getByRole('button').boundingBox()];
    expect(boxes).not.toContain(null);
    await page.keyboard.press('Escape');
    return boxes;
  };
  const progress = await rowIn('progress');
  expect(await rowIn('update')).toEqual(progress);
});

test('the story at Full Height keeps its width beside a collapsed right side', async ({ page }) => {
  test.skip(isMobile(), 'Story widths are desktop only');
  await open(page, 'gameViewer', { FORMAMORPH_gamePanelRightCollapsed: 'true', FORMAMORPH_gamePanelStoryWidth: 'fullHeight' });
  const before = await positions(page);
  await show(page, 'gameViewer', 'two');
  await expect(circle(page)).toBeVisible();
  expect(await positions(page)).toEqual(before);
  // The room beside the header's buttons is the circle's own.
  const at = (await circle(page).boundingBox())!;
  const story = (await page.getByPlaceholder(/Type your action/).boundingBox())!;
  expect(story.x + story.width).toBeLessThanOrEqual(at.x);
});

test('a download shows from the list, from its setting and from the start of a session', async ({ page }) => {
  await page.route('**/coref-dev/manifest.json', () => {}); // held for the whole test, so the download stays at its start
  await openApp(page);
  await page.getByText('Loaded default worlds').waitFor({ state: 'visible' });
  const preparing = page.getByRole('button', { name: 'Downloads: preparing' });
  await expect(circle(page)).toHaveCount(0);

  await gotoDev(page, 'mainMenu', { modal: 'settings', tab: 'data', subtab: 'downloads', mode: 'simple' });
  await list(page).getByRole('button', { name: 'Download Character Mentions' }).click();
  await page.keyboard.press('Escape');
  await expect(preparing).toBeVisible();

  // Cancel in the popover is the list's own: it turns the setting off.
  await preparing.click();
  await popover(page).getByRole('button', { name: 'Cancel Character Mentions Download' }).click();
  expect(await page.evaluate(() => localStorage.getItem('FORMAMORPH_characterMentions'))).toBe('false');
  await expect(popover(page).getByRole('button', { name: 'Download Character Mentions' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(circle(page)).toHaveCount(0);

  // The route opens its dialog when the dialog's name changes.
  await gotoDev(page, 'mainMenu');
  await gotoDev(page, 'mainMenu', { modal: 'settings', tab: 'display', mode: 'simple' });
  await page.getByRole('checkbox', { name: 'Character Mentions' }).click();
  await page.keyboard.press('Escape');
  await expect(preparing).toBeVisible();

  await page.reload();
  await expect(preparing).toBeVisible();
});
