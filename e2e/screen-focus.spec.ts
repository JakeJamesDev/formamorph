import { expect, test, type Page } from '@playwright/test';
import { openApp } from './app';

/**
 * Where focus lands as a screen closes, in a browser: a hidden menu refuses focus there, and the dialogs
 * and popups that led to the screen run their real exits. jsdom has neither.
 */

async function openMenu(page: Page, extra: Record<string, unknown> = {}): Promise<void> {
  await page.route('**/worlds?*', (route) => route.fulfill({ json: { success: true, data: [], total: 0 } }));
  await openApp(page, extra);
  await page.getByText('Loaded default worlds').waitFor({ state: 'visible' });
}

async function closeCommunity(page: Page): Promise<void> {
  const region = page.getByRole('region', { name: 'Community Creations' });
  await region.waitFor();
  // Open, not opening: the menu is hidden.
  await expect(page.locator('[data-main-menu]')).toBeHidden();
  await region.getByRole('button', { name: 'Back' }).first().click();
  await expect(region).toHaveCount(0);
}

test.describe('focus as a screen closes', () => {
  test('returns to Edit World in the world dialog', async ({ page }) => {
    await openMenu(page);
    await page.getByRole('heading', { name: 'Emberwatch', exact: true }).click();
    const edit = page.getByRole('dialog', { name: /Emberwatch/ }).getByRole('button', { name: 'Edit World' });
    await edit.click();
    const editor = page.getByRole('region', { name: 'World Editor' });
    await expect(page.locator('[data-main-menu]')).toBeHidden();
    await editor.getByRole('button', { name: 'Back' }).first().click();
    await expect(editor).toHaveCount(0);
    await expect(edit).toBeFocused();
  });

  test('then returns from the world dialog to the world that opened it', async ({ page }) => {
    await openMenu(page);
    const tile = page.getByRole('heading', { name: 'Emberwatch', exact: true }).locator('xpath=ancestor::*[self::button or @tabindex="0"][1]');
    await tile.click();
    const dialog = page.getByRole('dialog', { name: /Emberwatch/ });
    await dialog.getByRole('button', { name: 'Edit World' }).click();
    const editor = page.getByRole('region', { name: 'World Editor' });
    await expect(page.locator('[data-main-menu]')).toBeHidden();
    await editor.getByRole('button', { name: 'Back' }).first().click();
    await expect(editor).toHaveCount(0);

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(tile).toBeFocused();
  });

  test('returns to the Community Creations button, with the age gate answered on the way', async ({ page }) => {
    test.skip(test.info().project.name !== 'desktop', 'The button folds into a popup on mobile.');
    await openMenu(page, { FORMAMORPH_ageGate: '' });
    const button = page.getByRole('button', { name: 'Community Creations' });
    await button.click();
    await page.getByRole('dialog', { name: /Adult Content Ahead/ }).getByRole('button', { name: 'Accept', exact: true }).click();
    await closeCommunity(page);
    await expect(button).toBeFocused();
  });

  test('returns to the folded menu that held the Community Creations button', async ({ page }) => {
    test.skip(test.info().project.name !== 'mobile', 'The button folds into a popup on mobile only.');
    await openMenu(page);
    const trigger = page.getByRole('button', { name: 'Menu', exact: true });
    await trigger.click();
    await page.getByRole('button', { name: 'Community Creations' }).click();
    await closeCommunity(page);
    await expect(trigger).toBeFocused();
  });
});
