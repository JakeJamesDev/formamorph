import { expect, test, type Page } from '@playwright/test';
import { gotoDev, openApp } from './app';

/** The dev game on `fixture`, on `tab`, in `theme`; no spec makes an AI call, so the endpoint dialog is waved off. */
async function openGame(page: Page, fixture: string, tab: string, theme: 'light' | 'dark') {
  await page.addInitScript((value) => localStorage.setItem('vite-ui-theme', value), theme);
  await openApp(page);
  await gotoDev(page, 'gameViewer', { tab, fixture });
  await page.getByRole('button', { name: 'Continue anyway' }).click({ timeout: 60_000 });
}

test.describe('Effects tab and callouts in play', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 1280) < 768, 'the frames are desktop only');

  for (const theme of ['light', 'dark'] as const) {
    test(`frames the Effects tab in ${theme}`, async ({ page }) => {
      // The player holds Steeled and a Hidden Effect; the Courier holds Winded, a Permanent Oath and a Hidden one.
      await openGame(page, 'entityEffects', 'effects', theme);
      const yours = page.getByRole('region', { name: 'Your effects' });
      await expect(yours.getByRole('listitem')).toHaveText([/^Steeled/], { timeout: 30_000 });
      await yours.getByRole('button', { name: /Steeled/ }).click();
      await expect(page.getByRole('list', { name: 'Steeled changes' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Courier effects' }).getByRole('listitem')).toHaveText([/^Winded/, /^Courier's Oath/]);
      await page.screenshot({ path: `.scratch/frames/effects-tab-${theme}.png`, animations: 'disabled' });
    });
  }

  test('a Healing Tonic used from Inventory calls out on the Vigor row, and Inventory lists no Effects', async ({ page }) => {
    await openGame(page, 'items', 'inventory', 'light');
    await page.getByRole('button', { name: 'Use Healing Tonic' }).first().click();
    await expect(page.getByRole('list', { name: 'Effects' })).toHaveCount(0);
    await page.getByRole('tab', { name: 'Stats' }).click();
    const callout = page.getByRole('status').filter({ hasText: 'Healing Tonic' });
    await expect(callout).toHaveText('Healing Tonic+2 Vigor');
    await page.screenshot({ path: '.scratch/frames/stat-callout-light.png', animations: 'disabled' });
  });
});
