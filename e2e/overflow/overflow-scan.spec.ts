import { expect, test, type Page } from '@playwright/test';
import { openApp } from '../app';
import { openRoute, readRoutes } from './routes';
import { scanOverflow } from './scan';

// The overflow check's own scanner, against elements placed on real screens.

const LONG = 'A label far longer than the box that holds it';

/** Adds a probe element over the menu, styled by `css`, holding `text`. */
async function place(page: Page, id: string, css: string, text = LONG): Promise<void> {
  await page.evaluate(([i, c, t]) => {
    const el = document.createElement('div');
    el.id = i;
    el.style.cssText = `position:fixed;top:10px;left:10px;font-size:16px;${c}`;
    el.textContent = t;
    document.body.append(el);
  }, [id, css, text] as const);
}

const probesOnly = (found: Awaited<ReturnType<typeof scanOverflow>>) => found.filter((o) => o.selector.startsWith('#probe-'));

test.describe('overflow scan', () => {
  test.beforeEach(async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'The scanner reads layout the same way on both viewports.');
    await openApp(page);
  });

  test('reports horizontal overflow with screen, selector and pixels, and nothing once it fits', async ({ page }) => {
    await place(page, 'probe-wide', 'width:60px;white-space:nowrap');
    const found = probesOnly(await scanOverflow(page, 'mainMenu', []));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ screen: 'mainMenu', selector: '#probe-wide', kind: 'horizontal', text: LONG });
    const textWidth = await page.evaluate(() => document.getElementById('probe-wide')!.scrollWidth);
    expect(found[0].px).toBe(Math.round(textWidth - 60));

    await page.evaluate(() => { document.getElementById('probe-wide')!.style.width = 'max-content'; });
    expect(probesOnly(await scanOverflow(page, 'mainMenu', []))).toEqual([]);
  });

  test('reports an ellipsis and text cut by a fixed height', async ({ page }) => {
    await place(page, 'probe-ellipsis', 'width:60px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis');
    await place(page, 'probe-short', 'width:120px;height:20px;overflow:hidden');
    const found = probesOnly(await scanOverflow(page, 'mainMenu', []));
    expect(found.map((o) => [o.selector, o.kind])).toEqual([['#probe-ellipsis', 'ellipsis'], ['#probe-short', 'clipped']]);
    expect(found.every((o) => o.px > 1)).toBe(true);
  });

  test('reports text cut by a clipping ancestor it is wider than', async ({ page }) => {
    await page.evaluate((t) => {
      const outer = document.createElement('div');
      outer.id = 'probe-frame';
      outer.style.cssText = 'position:fixed;top:10px;left:10px;width:60px;overflow:hidden';
      const inner = document.createElement('p');
      inner.style.cssText = 'width:max-content;margin:0';
      inner.textContent = t;
      outer.append(inner);
      document.body.append(outer);
    }, LONG);
    const found = (await scanOverflow(page, 'mainMenu', [])).filter((o) => o.selector.startsWith('#probe-frame'));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ selector: '#probe-frame > p', kind: 'horizontal' });
  });

  test('measures an inline-flex button on its own box', async ({ page }) => {
    await page.evaluate((t) => {
      const frame = document.createElement('div');
      frame.id = 'probe-row';
      frame.style.cssText = 'position:fixed;top:10px;left:10px;width:400px';
      const button = document.createElement('button');
      button.style.cssText = 'display:inline-flex;width:60px;white-space:nowrap;overflow:hidden';
      button.textContent = t;
      frame.append(button);
      document.body.append(frame);
    }, LONG);
    const found = (await scanOverflow(page, 'mainMenu', [])).filter((o) => o.selector.startsWith('#probe-row'));
    expect(found.map((o) => [o.selector, o.kind])).toEqual([['#probe-row > button', 'horizontal']]);
  });

  test('reports text cut at the bottom by a fixed-height ancestor', async ({ page }) => {
    await page.evaluate((t) => {
      const card = document.createElement('div');
      card.id = 'probe-card';
      card.style.cssText = 'position:fixed;top:10px;left:10px;width:120px;height:30px;overflow:hidden';
      const line = document.createElement('p');
      line.style.cssText = 'margin:0';
      line.textContent = t;
      card.append(line);
      document.body.append(card);
    }, LONG);
    const found = (await scanOverflow(page, 'mainMenu', [])).filter((o) => o.selector.startsWith('#probe-card'));
    expect(found.map((o) => [o.selector, o.kind])).toEqual([['#probe-card > p', 'clipped']]);
  });

  test('builds the selector past an id that changes on each load', async ({ page }) => {
    await page.evaluate((t) => {
      const outer = document.createElement('section');
      outer.id = 'probe-stable';
      const inner = document.createElement('div');
      inner.id = 'radix-_r_7_-content';
      inner.style.cssText = 'position:fixed;top:10px;left:10px;width:60px;white-space:nowrap';
      inner.textContent = t;
      outer.append(inner);
      document.body.append(outer);
    }, LONG);
    const found = (await scanOverflow(page, 'mainMenu', [])).filter((o) => o.selector.startsWith('#probe-stable'));
    expect(found.map((o) => o.selector)).toEqual(['#probe-stable > div']);
  });

  test('leaves a scroll container alone', async ({ page }) => {
    await place(page, 'probe-scroll', 'width:60px;white-space:nowrap;overflow-x:auto');
    expect(probesOnly(await scanOverflow(page, 'mainMenu', []))).toEqual([]);
  });

  test('leaves the text a player types alone', async ({ page }) => {
    await page.evaluate((t) => {
      const field = document.createElement('textarea');
      field.id = 'probe-field';
      field.style.cssText = 'position:fixed;top:10px;left:10px;width:60px;height:20px;overflow:hidden;white-space:nowrap';
      // A default value is a text node, as in a field the app fills.
      field.textContent = t;
      document.body.append(field);
    }, LONG);
    expect(probesOnly(await scanOverflow(page, 'mainMenu', []))).toEqual([]);
  });

  test('skips an allow-listed element on its screen or on any screen, and only there', async ({ page }) => {
    await place(page, 'probe-wide', 'width:60px;white-space:nowrap');
    const onScreen = [{ screen: 'mainMenu', selector: '#probe-wide', reason: 'the design' }];
    expect(probesOnly(await scanOverflow(page, 'mainMenu', onScreen))).toEqual([]);
    expect(probesOnly(await scanOverflow(page, 'mainMenu', [{ screen: 'any', selector: '#probe-wide', reason: 'the design' }]))).toEqual([]);
    expect(probesOnly(await scanOverflow(page, 'settings', onScreen))).toHaveLength(1);
  });
});

test('a screen the check opens reports an overflow placed on it', async ({ context }, info) => {
  test.skip(info.project.name !== 'desktop', 'One viewport proves the runner.');
  const listPage = await context.newPage();
  await openApp(listPage);
  const route = (await readRoutes(listPage)).find((r) => r.screen === 'settings.display');
  await listPage.close();
  expect(route).toBeDefined();
  const page = await context.newPage();
  expect(await openRoute(page, 'en', route!)).toBeNull();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').evaluate((dialog, t) => {
    const el = document.createElement('div');
    el.id = 'probe-in-dialog';
    el.style.cssText = 'width:60px;white-space:nowrap';
    el.textContent = t;
    dialog.append(el);
  }, LONG);
  expect(probesOnly(await scanOverflow(page, route!.screen, []))).toMatchObject([{ screen: 'settings.display', selector: '#probe-in-dialog', kind: 'horizontal' }]);
});
