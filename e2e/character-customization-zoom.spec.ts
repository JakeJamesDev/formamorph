import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { openApp } from './app';

/**
 * The Character Customization screen's open and close zoom, sampled frame by frame with the animation clock
 * held. It zooms as the World Editor does: 95% at the window's center and a fade over 150 ms, the dim with
 * it, and the library on screen beneath for the whole zoom both ways.
 */

const ZOOM_MS = 150;
const FRAME_TIMES = [0, 40, 75, 110, 149];
const WORLD_EDITOR_OPEN = [[0.95, 0, 0], [0.972, 0.445, 0.445], [0.99, 0.802, 0.802], [0.998, 0.954, 0.954], [1, 1, 1]];
const WORLD_EDITOR_CLOSE = [[1, 1, 1], [0.978, 0.555, 0.555], [0.96, 0.198, 0.198], [0.952, 0.046, 0.046], [0.95, 0, 0]];
const painted = (frames: Sample[]) => frames.map((f) => [f.scale, f.opacity, f.dim]);
const BOX = 'section[aria-label="Avatar Customization"]';

interface Sample {
  scale: number;
  opacity: number;
  dim: number;
  origin: string;
  libraryShown: boolean;
}

async function holdClock(page: Page): Promise<CDPSession> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  return cdp;
}

async function zoomDuration(page: Page): Promise<number> {
  await page.waitForFunction((selector) => {
    const box = document.querySelector(selector);
    return !!box && box.getAnimations().length > 0;
  }, BOX);
  return page.evaluate((selector) => Number(document.querySelector(selector)!.getAnimations()[0].effect!.getTiming().duration), BOX);
}

async function sample(page: Page, t: number): Promise<Sample> {
  return page.evaluate(async ({ selector, t }) => {
    for (const animation of document.getAnimations()) animation.currentTime = t;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const style = getComputedStyle(document.querySelector(selector)!);
    const matrix = new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform);
    const dim = [...document.querySelectorAll('[data-dim-layer]')].map((el) => Number(getComputedStyle(el).opacity)).at(-1) ?? 0;
    const library = [...document.querySelectorAll('button')].find((b) => /Community Creations/.test(b.textContent ?? ''));
    return {
      scale: Math.round(matrix.a * 1000) / 1000,
      opacity: Math.round(Number(style.opacity) * 1000) / 1000,
      dim: Math.round(dim * 1000) / 1000,
      origin: style.transformOrigin,
      libraryShown: !!library && library.checkVisibility(),
    };
  }, { selector: BOX, t });
}

async function sampleZoom(page: Page, direction: 'open' | 'close'): Promise<Sample[]> {
  const samples: Sample[] = [];
  for (const t of FRAME_TIMES) {
    samples.push(await sample(page, t));
    await page.screenshot({ path: `.scratch/frames/avatar-screen-${direction}-${String(t).padStart(3, '0')}.png` });
  }
  return samples;
}

/** The library grid's scroll offset, from the scroller that holds the world cards. */
const libraryScroll = (page: Page) => page.evaluate(() => {
  const card = [...document.querySelectorAll('h3, h2')].find((h) => h.textContent === 'Emberwatch');
  let node = card?.parentElement ?? null;
  while (node && node.scrollHeight <= node.clientHeight) node = node.parentElement;
  return node ? node.scrollTop : -1;
});

test.describe('the Character Customization zoom', () => {
  test('opens and closes from the center over the library, as the World Editor does', async ({ page }) => {
    test.skip(test.info().project.name !== 'desktop', 'One 1280-wide run, in the dark theme.');
    // Short enough that the bundled worlds scroll.
    await page.setViewportSize({ width: 1280, height: 420 });
    await openApp(page, { 'vite-ui-theme': 'dark' });
    await page.getByText('Loaded default worlds').waitFor({ state: 'visible' });
    await page.mouse.move(640, 250);
    await page.mouse.wheel(0, 400);
    await expect.poll(() => libraryScroll(page)).toBeGreaterThan(0);
    const scrolled = await libraryScroll(page);

    const cdp = await holdClock(page);
    await page.evaluate(() => (window as unknown as { __fmDev: { requestSurface: (route: { id: string }) => void } })
      .__fmDev.requestSurface({ id: 'avatar' }));
    expect(await zoomDuration(page)).toBe(ZOOM_MS);
    const open = await sampleZoom(page, 'open');
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });

    const viewport = page.viewportSize()!;
    const center = `${viewport.width / 2}px ${viewport.height / 2}px`;
    for (const frame of open) {
      expect(frame.origin).toBe(center);
      expect(frame.libraryShown).toBe(true);
    }
    expect(painted(open)).toEqual(WORLD_EDITOR_OPEN);
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('button')]
      .some((b) => /Community Creations/.test(b.textContent ?? '') && b.checkVisibility()))).toBe(false);

    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
    await page.locator(BOX).getByRole('button', { name: 'Back' }).click();
    expect(await zoomDuration(page)).toBe(ZOOM_MS);
    const close = await sampleZoom(page, 'close');
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });

    for (const frame of close) {
      expect(frame.origin).toBe(center);
      expect(frame.libraryShown).toBe(true);
    }
    expect(painted(close)).toEqual(WORLD_EDITOR_CLOSE);
    await expect(page.locator(BOX)).toHaveCount(0);
    // The menu was hidden, not rebuilt, so the library is where the player left it.
    expect(await libraryScroll(page)).toBe(scrolled);
  });
});
