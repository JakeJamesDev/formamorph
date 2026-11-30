import { expect, test, type Page } from '@playwright/test';
import { gotoDev, openApp } from './app';

const TRIGGERS = '[data-testid="global-stats"] [role=button][aria-label$=" breakdown"], [data-testid="entity-stats"] [role=button][aria-label$=" breakdown"]';

/** Every stat row's box, so a breakdown that moved one shows. */
const rowBoxes = (page: Page) => page.$$eval(TRIGGERS, (rows) => rows.map((row) => {
  const box = row.getBoundingClientRect();
  return [row.getAttribute('aria-label'), Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)].join(':');
}));

/** A save where the player holds Steeled and a Hidden Effect, and the Courier is Winded. */
async function openGame(page: Page, theme: 'light' | 'dark', mobile: boolean) {
  await page.addInitScript((value) => localStorage.setItem('vite-ui-theme', value), theme);
  await openApp(page);
  await gotoDev(page, 'gameViewer', { tab: 'stats', fixture: 'entityEffects' });
  // No spec makes an AI call, so the game opens on the unreachable endpoint's dialog.
  await page.getByRole('button', { name: 'Continue anyway' }).click({ timeout: 60_000 });
  if (mobile) await page.getByRole('tab', { name: 'Status', exact: true }).click();
  await expect(page.locator(TRIGGERS).first()).toBeVisible({ timeout: 60_000 });
}

const resolve = (page: Page) => page.locator('[data-testid="global-stats"] [role=button][aria-label="Resolve breakdown"]');

test.describe('Stat breakdown in play', () => {
  test('opening each stat breakdown moves no stat row', async ({ page }, testInfo) => {
    await openGame(page, 'light', testInfo.project.name === 'mobile');
    const before = await rowBoxes(page);
    expect(before.length).toBeGreaterThan(2);
    for (let index = 0; index < before.length; index++) {
      const target = page.locator(TRIGGERS).nth(index);
      await target.click();
      await expect(target).toHaveAttribute('data-state', 'open');
      expect(await rowBoxes(page)).toEqual(before);
      await target.click();
      await expect(target).toHaveAttribute('data-state', 'closed');
    }
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`frames the player's Resolve breakdown in ${theme}`, async ({ page }, testInfo) => {
      const mobile = testInfo.project.name === 'mobile';
      test.skip(mobile && theme === 'dark', 'one mobile frame');
      await openGame(page, theme, mobile);
      await resolve(page).click();
      const breakdown = page.getByRole('group', { name: 'Resolve breakdown' });
      await expect(breakdown.getByText('Steeled')).toBeVisible();
      await expect(breakdown.getByText('Unknown source')).toBeVisible();
      await page.screenshot({ path: `.scratch/frames/stat-breakdown-${mobile ? 'mobile' : theme}.png`, animations: 'disabled' });
    });
  }
});
