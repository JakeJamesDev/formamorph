import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { openApp, openWorldEditor } from './app';

/**
 * The World Editor screen's open and close zoom, sampled frame by frame with the animation clock held.
 *
 * The numbers are the build before the editor became a screen, where it was a dialog: the box zooms from
 * 95% at the window's center and fades over 150 ms, the dim fades with it, and the library stays on
 * screen beneath for the whole zoom both ways. Run with `E2E_ZOOM_REFERENCE=1` against that build to
 * record it again; the menu's hide after the open zoom is the screen's own and is skipped there.
 */

const REFERENCE = process.env.E2E_ZOOM_REFERENCE === '1';
/** The reference build's zoom length, in ms. */
const ZOOM_MS = 150;
const FRAME_TIMES = [0, 40, 75, 110, 149];
/** Scale, box opacity and dim opacity per frame, as the reference build painted them. */
const REFERENCE_OPEN = [[0.95, 0, 0], [0.972, 0.445, 0.445], [0.99, 0.802, 0.802], [0.998, 0.954, 0.954], [1, 1, 1]];
const REFERENCE_CLOSE = [[1, 1, 1], [0.978, 0.555, 0.555], [0.96, 0.198, 0.198], [0.952, 0.046, 0.046], [0.95, 0, 0]];
const painted = (frames: Sample[]) => frames.map((f) => [f.scale, f.opacity, f.dim]);
/** Marked by `markBox`: the screen's section, or the dialog box in the reference build. */
const BOX = '[data-zoom-box]';

/** Marks the editor's box as it mounts, in either build. */
async function markBox(page: Page): Promise<void> {
  await page.evaluate(() => {
    const mark = () => {
      const box = document.querySelector('section[aria-label="World Editor"]')
        ?? [...document.querySelectorAll('[role="dialog"]')].find((d) => d.querySelector(':scope > h2')?.textContent === 'World Editor');
      box?.setAttribute('data-zoom-box', '');
    };
    new MutationObserver(mark).observe(document.body, { childList: true, subtree: true });
  });
}

interface Sample {
  t: number;
  scale: number;
  opacity: number;
  dim: number;
  origin: string;
  libraryShown: boolean;
}

/** Holds every animation at its first frame, so each can be sought one frame at a time. */
async function holdClock(page: Page): Promise<CDPSession> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  return cdp;
}

async function releaseClock(cdp: CDPSession): Promise<void> {
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
}

/** The box's zoom animation's duration, once it has started. */
async function zoomDuration(page: Page): Promise<number> {
  await page.waitForFunction((selector) => {
    const box = document.querySelector(selector);
    return !!box && box.getAnimations().length > 0;
  }, BOX);
  return page.evaluate((selector) => Number(document.querySelector(selector)!.getAnimations()[0].effect!.getTiming().duration), BOX);
}

/** Seeks every running animation to `t` ms and reads the frame. */
async function sample(page: Page, t: number): Promise<Sample> {
  return page.evaluate(async ({ selector, t }) => {
    for (const animation of document.getAnimations()) animation.currentTime = t;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const box = document.querySelector(selector) as HTMLElement;
    const style = getComputedStyle(box);
    const matrix = new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform);
    const dim = [...document.querySelectorAll('[data-dim-layer]')].map((el) => Number(getComputedStyle(el).opacity)).at(-1) ?? 0;
    const library = [...document.querySelectorAll('button')].find((b) => /Community Creations/.test(b.getAttribute('aria-label') ?? b.textContent ?? ''));
    return {
      t,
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
    await page.screenshot({ path: `.scratch/frames/editor-zoom-${direction}-${String(t).padStart(3, '0')}${REFERENCE ? '-reference' : ''}.png` });
  }
  return samples;
}

test.describe('the World Editor zoom', () => {
  test('opens and closes from the center over the library, as the dialog did', async ({ page }) => {
    test.skip(test.info().project.name !== 'desktop', 'One 1280-wide run, in the dark theme.');
    await openApp(page, { 'vite-ui-theme': 'dark' });
    await page.getByText('Loaded default worlds').waitFor({ state: 'visible' });

    await markBox(page);
    const cdp = await holdClock(page);
    const opening = openWorldEditor(page);
    expect(await zoomDuration(page)).toBe(ZOOM_MS);
    const open = await sampleZoom(page, 'open');
    await releaseClock(cdp);
    await opening;

    const viewport = page.viewportSize()!;
    const center = `${viewport.width / 2}px ${viewport.height / 2}px`;
    for (const frame of open) {
      expect(frame.origin).toBe(center);
      expect(frame.libraryShown).toBe(true);
    }
    expect(painted(open)).toEqual(REFERENCE_OPEN);
    if (!REFERENCE) {
      await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('button')]
        .some((b) => /Community Creations/.test(b.textContent ?? '') && b.checkVisibility()))).toBe(false);
    }

    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
    await page.locator(BOX).getByRole('button', { name: 'Back' }).first().click();
    expect(await zoomDuration(page)).toBe(ZOOM_MS);
    const close = await sampleZoom(page, 'close');
    await releaseClock(cdp);

    for (const frame of close) {
      expect(frame.origin).toBe(center);
      expect(frame.libraryShown).toBe(true);
    }
    expect(painted(close)).toEqual(REFERENCE_CLOSE);
    await expect(page.locator(BOX)).toHaveCount(0);
  });

  test('takes real clicks over the world dialog that opened it, and gives the dialog back', async ({ page }) => {
    test.skip(test.info().project.name !== 'desktop', 'Hit-testing needs one run.');
    await openApp(page);
    await page.getByText('Loaded default worlds').waitFor({ state: 'visible' });
    await page.getByRole('heading', { name: 'Emberwatch', exact: true }).click();
    const details = page.getByRole('dialog', { name: /Emberwatch/ });
    await details.getByRole('button', { name: 'Edit World' }).click();

    // A real click lands only where nothing, such as the hidden dialog's pointer lock, blocks it.
    const editor = page.getByRole('region', { name: 'World Editor' });
    await editor.getByRole('tab', { name: /^Stats/ }).first().click();
    await expect(editor.getByRole('tab', { name: /^Stats/ }).first()).toHaveAttribute('data-state', 'active');
    await expect(details).toBeHidden();

    // The dialog returns as it was left: its open fade does not play again.
    await page.evaluate(() => {
      const w = window as unknown as { __faded: number[] };
      w.__faded = [];
      const frame = () => {
        const dialog = [...document.querySelectorAll<HTMLElement>('[role="dialog"][data-state="open"]')]
          .find((d) => d.textContent?.includes('Emberwatch') && d.checkVisibility());
        const opacity = dialog ? Number(getComputedStyle(dialog).opacity) : 1;
        if (opacity < 0.99) w.__faded.push(opacity);
        if (document.querySelector('section[aria-label="World Editor"]') || w.__faded.length === 0) requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    await editor.getByRole('button', { name: 'Back' }).first().click();
    await expect(editor).toHaveCount(0);
    await expect(details).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __faded: number[] }).__faded)).toEqual([]);
    await expect.poll(() => page.evaluate(() => document.activeElement?.closest('[role="dialog"]')?.textContent?.includes('Emberwatch') ?? false)).toBe(true);
    // The dialog takes clicks again, and Escape still closes it.
    await details.getByRole('button', { name: 'Edit World' }).hover();
    await page.keyboard.press('Escape');
    await expect(details).toBeHidden();
  });
});
