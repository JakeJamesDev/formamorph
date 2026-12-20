import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { centerOf, mapOf, nameAt, openGame, travelBox, travels } from './localMap';

/**
 * Travel from the Local Map in a real browser: a real double click lands one travel, and the box under the pointer
 * stays the same one, because the camera holds. jsdom has no layout and no hit-testing, so only a browser can say.
 */

const FRAMES = '.scratch/frames';

test.beforeEach(({ page }) => { page.on('pageerror', (error) => console.error(error.message)); });

test.describe('Local Map travel', () => {
  test('a double click on a map box lands one travel, and the same box stays under the pointer', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the pointer is a desktop one');
    await page.setViewportSize({ width: 1600, height: 900 });
    await openGame(page);
    const box = await travelBox(page);
    const name = (await box.getAttribute('aria-label'))!;
    const at = await centerOf(box);
    const before = await travels(page);

    await page.mouse.dblclick(at.x, at.y);

    await expect.poll(() => travels(page)).toBe(before + 1);
    // Past the camera's glide, so a camera that moved would show another box here.
    await page.waitForTimeout(600);
    expect(await nameAt(page, at)).toBe(name);
    await expect(mapOf(page).getByRole('button', { name, exact: true })).toHaveAttribute('aria-current', 'location');
  });

  test('a double click on a list row lands one travel, and the same row stays under the pointer', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the pointer is a desktop one');
    await page.setViewportSize({ width: 1600, height: 900 });
    await openGame(page);
    await expect(mapOf(page)).toBeVisible({ timeout: 30_000 });
    const row = page.locator('li > button:not([aria-disabled]):not([aria-current])').first();
    await row.scrollIntoViewIfNeeded();
    const name = (await row.innerText()).trim();
    const at = await centerOf(row);
    const rowNames = () => page.locator('li > button').filter({ hasText: /\S/ }).allInnerTexts();
    const namesBefore = await rowNames();
    const before = await travels(page);

    await page.mouse.dblclick(at.x, at.y);

    await expect.poll(() => travels(page)).toBe(before + 1);
    const here = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('li')?.textContent?.trim(), at);
    expect(here).toBe(name);
    await expect(page.locator('li > button[aria-current="location"]')).toHaveText(name);
    expect(await rowNames()).toEqual(namesBefore);
  });

  test('a tap on a map box travels at 390 by 844', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'a touch layout');
    await page.setViewportSize({ width: 390, height: 844 });
    await openGame(page);
    await page.getByRole('tab', { name: 'Status' }).tap();
    const box = await travelBox(page);
    const before = await travels(page);
    await box.tap();
    await expect.poll(() => travels(page)).toBe(before + 1);
  });

  for (const theme of ['dark', 'light'] as const) {
    test(`frame: the tab after travel, camera held, ${theme}`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'the 1600 by 900 frame');
      await page.setViewportSize({ width: 1600, height: 900 });
      await openGame(page, theme);
      await page.evaluate((t) => document.documentElement.classList.toggle('dark', t === 'dark'), theme);
      const box = await travelBox(page);
      await box.click();
      await expect.poll(() => travels(page)).toBe(1);
      await page.waitForTimeout(600);
      await page.getByRole('status').first().waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});
      mkdirSync(FRAMES, { recursive: true });
      await page.screenshot({ path: `${FRAMES}/03-held-${theme}.png` });
    });
  }
});
