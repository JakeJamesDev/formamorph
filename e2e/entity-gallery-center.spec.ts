import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { openApp } from './app';

/** An entity with several images shows each one centered in the left panel. jsdom lays nothing out, so it is measured here. */

const image = (width: number, height: number) => ({
  data: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="teal"/></svg>`)}`,
});

test('each picture of a gallery sits centered in the entity view', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'The entity view sits above the tabs in landscape only');
  const world = JSON.parse(readFileSync('src/lib/devFixtures/whiteRoomWorld.json', 'utf8'));
  const entity = world.entities[0];
  // The tall one is limited by the panel's height, the wide one by its width.
  entity.images = [image(832, 1216), image(1216, 832)];
  await page.route('**/whiteRoomWorld.json*', (route) => route.fulfill({
    contentType: 'application/javascript', body: `export default ${JSON.stringify(world)}`,
  }));
  await page.route('**/v1/models', (route) => route.fulfill({ json: { data: [{ id: 'e2e-model' }] } }));
  await openApp(page, {}, { url: '/#dev?view=gameViewer&fixture=whiteRoom&tab=entities' });

  const picture = page.locator(`img[alt="${entity.name}"]`);
  const next = page.getByRole('button', { name: 'Next image' });
  const measure = async (naturalWidth: number) => {
    await expect.poll(() => picture.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(naturalWidth);
    const img = (await picture.boundingBox())!;
    const frame = (await next.locator('..').boundingBox())!;
    return { img, frame, offset: img.x + img.width / 2 - (frame.x + frame.width / 2) };
  };

  const tall = await measure(832);
  // The picture leaves room at its sides, so a picture against one edge shows.
  expect(tall.img.width).toBeLessThan(tall.frame.width - 10);
  expect(Math.abs(tall.offset)).toBeLessThan(1);

  await next.click();
  expect(Math.abs((await measure(1216)).offset)).toBeLessThan(1);
});
