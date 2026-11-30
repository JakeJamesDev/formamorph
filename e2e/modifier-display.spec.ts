import { expect, test, type Page } from '@playwright/test';
import { gotoDev, openApp } from './app';

const STATE_BUTTONS: Record<string, string> = { breakdown: 'Stat Breakdown', calloutItem: 'Item Callout', calloutScript: 'Script Callout' };
const row = (page: Page, name: string) => page.locator(`section[aria-label="Mira panel"] [role=button][aria-label="${name} breakdown"]`);
const breakdown = (page: Page, name: string) => page.getByRole('group', { name: `${name} breakdown` });

/** Moves the mouse in small steps, as a hand does, so the pointer crosses whatever lies between. */
const walk = async (page: Page, from: { x: number; y: number }, to: { x: number; y: number }) => {
  for (let i = 1; i <= 10; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / 10, from.y + ((to.y - from.y) * i) / 10);
};

/** Every stat row's box in both panels, against its own panel, so a page scroll changes nothing. */
const rowBoxes = (page: Page) => page.$$eval('section[aria-label$=" panel"] [role=button][aria-label$=" breakdown"]', (rows) => rows.map((row) => {
  const box = row.getBoundingClientRect();
  const panel = row.closest('section')!.getBoundingClientRect();
  return [row.getAttribute('aria-label'), Math.round(box.x - panel.x), Math.round(box.y - panel.y), Math.round(box.width), Math.round(box.height)].join(':');
}));

/** The standalone page mounts outside the app, where `__fmDev` is not installed, so later states go by hash. */
const showState = (page: Page, tab: string) => page.evaluate((t) => { window.location.hash = `#dev?modal=modifierDisplay&tab=${t}`; }, tab);

test.describe('Modifier display', () => {
  test('opening any stat breakdown moves no row, in every Stats state', async ({ page }) => {
    await openApp(page);
    await gotoDev(page, 'mainMenu', { modal: 'modifierDisplay', tab: 'breakdown' });
    for (const tab of ['breakdown', 'calloutItem', 'calloutScript']) {
      await showState(page, tab);
      await expect(page.getByRole('button', { name: STATE_BUTTONS[tab], pressed: true })).toBeVisible({ timeout: 60_000 });
      await expect(row(page, 'Stamina')).toBeVisible({ timeout: 60_000 });
      const before = await rowBoxes(page);
      const names = before.map((entry) => entry.split(':')[0]);
      for (const [index, name] of names.entries()) {
        const target = page.locator('section[aria-label$=" panel"] [role=button][aria-label$=" breakdown"]').nth(index);
        // The Stat Breakdown state starts with two pinned open: a click closes those, and opens the rest.
        const wasOpen = (await target.getAttribute('data-state')) === 'open';
        await target.click();
        await expect(target).toHaveAttribute('data-state', wasOpen ? 'closed' : 'open');
        if (!wasOpen) await expect(page.getByRole('group', { name }).first()).toBeVisible();
        expect(await rowBoxes(page)).toEqual(before);
        if (!wasOpen) await target.click();
      }
    }
  });

  test('a tap opens a breakdown and the next tap closes it', async ({ page, isMobile, hasTouch }) => {
    test.skip(!isMobile && !hasTouch, 'the mobile project taps');
    await openApp(page);
    await gotoDev(page, 'mainMenu', { modal: 'modifierDisplay', tab: 'calloutItem' });
    await expect(row(page, 'Stamina')).toBeVisible({ timeout: 60_000 });
    await row(page, 'Stamina').tap();
    await expect(breakdown(page, 'Stamina')).toBeVisible();
    await row(page, 'Stamina').tap();
    await expect(breakdown(page, 'Stamina')).toBeHidden();
  });

  test('the mouse runs down the stats, each breakdown opening as the last one closes', async ({ page, isMobile, hasTouch }) => {
    test.skip(isMobile || hasTouch, 'hover is a mouse behavior');
    await openApp(page);
    await gotoDev(page, 'mainMenu', { modal: 'modifierDisplay', tab: 'calloutScript' });
    await expect(row(page, 'Stamina')).toBeVisible({ timeout: 60_000 });
    const names = ['Health', 'Stamina', 'Morale'];
    const points = [];
    for (const name of names) {
      const box = await row(page, name).boundingBox();
      if (!box) throw new Error('not laid out');
      points.push({ x: box.x + 40, y: box.y + 8 });
    }
    await page.mouse.move(points[0].x, points[0].y);
    await expect(breakdown(page, 'Health')).toBeVisible();
    for (let i = 1; i < names.length; i++) {
      await walk(page, points[i - 1], points[i]);
      // The one before closes, and taking the next with it was the bug.
      await expect(breakdown(page, names[i - 1])).toBeHidden();
      await expect(breakdown(page, names[i])).toBeVisible();
      await page.waitForTimeout(600);
      await expect(breakdown(page, names[i])).toBeVisible();
    }
  });
});
