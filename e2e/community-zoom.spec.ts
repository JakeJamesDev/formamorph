import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { gotoDev, openApp } from './app';
import { AGE_GATE_VERSION } from '../src/lib/ageGate';

/**
 * The Community Creations screen's zoom, sampled frame by frame with the animation clock held, and the
 * grid's loading state. `E2E_ZOOM_REFERENCE=1` records the zoom only, for a build with the browser as a dialog.
 */

const REFERENCE = process.env.E2E_ZOOM_REFERENCE === '1';
const ZOOM_MS = 150;
const FRAME_TIMES = [0, 40, 75, 110, 149];
const REFERENCE_OPEN = [[0.95, 0, 0], [0.972, 0.445, 0.445], [0.99, 0.802, 0.802], [0.998, 0.954, 0.954], [1, 1, 1]];
const REFERENCE_CLOSE = [[1, 1, 1], [0.978, 0.555, 0.555], [0.96, 0.198, 0.198], [0.952, 0.046, 0.046], [0.95, 0, 0]];
const painted = (frames: Sample[]) => frames.map((f) => [f.scale, f.opacity, f.dim]);
const BOX = '[data-zoom-box]';

const listing = (n: number, pending = false) => ({
  _id: `e2e-world-${n}`, id: `e2e-world-${n}`, kind: 'world',
  name: `E2E World ${n}`, description: '', tags: [], likes: n,
  author: { id: 'e2e-author', username: 'e2eauthor' },
  updated_at: `2026-02-${String(1 + (n % 27)).padStart(2, '0')}T00:00:00.000Z`,
  ...(pending ? { moderation_state: 'pending', submitted_at: '2026-02-01T00:00:00.000Z' } : {}),
});
/** More than a page of listings, two of them awaiting review. */
const CATALOG = [...Array.from({ length: 24 }, (_, i) => listing(i + 1)), listing(90, true), listing(91, true)];
const PINNED = 2;

const STAFF = { id: 'e2e-admin', username: 'e2eadmin', email: 'admin@example.com', accountType: 'admin', emailVerified: true };

/** A staff session, seeded rather than signed in, so the pinned review group shows. */
const staffSeed = { authToken: 'e2e-staff', currentUser: STAFF };

/**
 * Answers the account, the age gate and the catalog. `hold` keeps the catalog request open until released,
 * so a loading state can be read.
 */
async function stubServer(page: Page): Promise<{ hold: () => () => void }> {
  let gate: Promise<void> | null = null;
  await page.route(/\/auth\/me/, (route) => route.fulfill({ json: { user: STAFF } }));
  await page.route(/\/policies\/age-gate/, (route) => route.fulfill({
    json: { accepted: true, requiredVersion: AGE_GATE_VERSION, acceptedAt: '2026-01-01T00:00:00.000Z' },
  }));
  await page.route('**/worlds?*', async (route) => {
    if (gate) await gate;
    await route.fulfill({ json: { success: true, data: CATALOG, total: CATALOG.length } });
  });
  return {
    hold: () => {
      let release = () => {};
      gate = new Promise((resolve) => { release = () => { gate = null; resolve(); }; });
      return release;
    },
  };
}

/** Marks the browser's box as it mounts, in either build, and records what its first commit drew. */
async function markBox(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __firstCommit?: unknown };
    const find = () => document.querySelector('section[aria-label="Community Creations"]')
      ?? [...document.querySelectorAll('[role="dialog"]')].find((d) => d.querySelector('h2')?.textContent === 'Community Creations');
    new MutationObserver(() => {
      const box = find();
      if (!box) { delete w.__firstCommit; return; }
      if (box.hasAttribute('data-zoom-box')) return;
      box.setAttribute('data-zoom-box', '');
      const pinned = box.querySelector('section[aria-labelledby="pinned-review-heading"] > .grid');
      const grid = box.querySelector('[data-results-grid]');
      w.__firstCommit = {
        pinnedTiles: pinned?.childElementCount ?? 0,
        gridCards: [...(grid?.children ?? [])].filter((tile) => /E2E World/.test(tile.textContent ?? '')).length,
      };
    }).observe(document.body, { childList: true, subtree: true });
  });
}

interface Sample {
  t: number;
  scale: number;
  opacity: number;
  dim: number;
  origin: string;
  libraryShown: boolean;
  /** The pinned group's tile count, 0 when it is not drawn. */
  pinnedTiles: number;
  /** The main grid's tile count and its top edge, which move when anything above it reflows. */
  gridTiles: number;
  gridTop: number;
  /** Tiles in the results grid that show a listing rather than a skeleton. */
  cards: number;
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
    const box = document.querySelector(selector) as HTMLElement;
    const style = getComputedStyle(box);
    const matrix = new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform);
    const dim = [...document.querySelectorAll('[data-dim-layer]')]
      .map((el) => Number(getComputedStyle(el).opacity)).at(-1) ?? 0;
    const library = [...document.querySelectorAll('button')]
      .find((b) => !box.contains(b) && /Community Creations/.test(b.getAttribute('aria-label') ?? b.textContent ?? ''));
    const pinned = box.querySelector('section[aria-labelledby="pinned-review-heading"] > .grid');
    // Absent in the reference build, whose grid checks are skipped.
    const grid = box.querySelector<HTMLElement>('[data-results-grid]');
    return {
      t,
      scale: Math.round(matrix.a * 1000) / 1000,
      opacity: Math.round(Number(style.opacity) * 1000) / 1000,
      dim: Math.round(dim * 1000) / 1000,
      origin: style.transformOrigin,
      libraryShown: !!library && library.checkVisibility(),
      pinnedTiles: pinned?.childElementCount ?? 0,
      gridTiles: grid?.childElementCount ?? 0,
      gridTop: grid ? Math.round(grid.offsetTop) : -1,
      cards: [...(grid?.children ?? [])].filter((tile) => /E2E World/.test(tile.textContent ?? '')).length,
    };
  }, { selector: BOX, t });
}

async function sampleZoom(page: Page, direction: 'open' | 'close'): Promise<Sample[]> {
  const samples: Sample[] = [];
  for (const t of FRAME_TIMES) {
    samples.push(await sample(page, t));
    await page.screenshot({ path: `.scratch/frames/community-zoom-${direction}-${String(t).padStart(3, '0')}${REFERENCE ? '-reference' : ''}.png` });
  }
  return samples;
}

const menuButton = (page: Page) => page.getByRole('button', { name: 'Community Creations', exact: true }).first();
const backButton = (page: Page) => page.locator(BOX).getByRole('button', { name: 'Back' }).first();

test.describe('the Community Creations zoom', () => {
  test('opens and closes from the center over the library, holding the grid still', async ({ page }) => {
    test.skip(test.info().project.name !== 'desktop', 'One 1280-wide run, in the dark theme.');
    await stubServer(page);
    await openApp(page, { ...staffSeed, 'vite-ui-theme': 'dark' });
    await markBox(page);

    // A first visit, so the awaiting-review items are known before the measured one.
    await menuButton(page).click();
    await expect(page.locator(BOX).getByText('Awaiting Review')).toBeVisible();
    await expect(page.locator(BOX).getByText('E2E World 90')).toBeVisible();
    await backButton(page).click();
    await expect(page.locator(BOX)).toHaveCount(0);

    const cdp = await holdClock(page);
    await menuButton(page).click();
    expect(await zoomDuration(page)).toBe(ZOOM_MS);
    const first = await page.evaluate(() => (window as unknown as { __firstCommit: { pinnedTiles: number; gridCards: number } }).__firstCommit);
    const open = await sampleZoom(page, 'open');
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });

    const viewport = page.viewportSize()!;
    const center = `${viewport.width / 2}px ${viewport.height / 2}px`;
    for (const frame of open) {
      expect(frame.origin).toBe(center);
      expect(frame.libraryShown).toBe(true);
    }
    expect(painted(open)).toEqual(REFERENCE_OPEN);
    if (!REFERENCE) {
      // The window is drawn before the grid's cards, and the pinned group holds its place from that first commit.
      expect(first).toEqual({ pinnedTiles: PINNED, gridCards: 0 });
      for (const frame of open) {
        expect(frame.pinnedTiles).toBe(PINNED);
        expect(frame.gridTop).toBe(open[0].gridTop);
      }
      await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('button')]
        .some((b) => /Community Creations/.test(b.textContent ?? '') && !b.closest('[data-zoom-box]') && b.checkVisibility()))).toBe(false);
    }
    await expect(page.locator(BOX).getByText('E2E World 90')).toBeVisible();

    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
    await backButton(page).click();
    expect(await zoomDuration(page)).toBe(ZOOM_MS);
    const close = await sampleZoom(page, 'close');
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });

    for (const frame of close) {
      expect(frame.origin).toBe(center);
      expect(frame.libraryShown).toBe(true);
    }
    expect(painted(close)).toEqual(REFERENCE_CLOSE);
    if (!REFERENCE) {
      // Nothing reflows while the box zooms away: the same rows, the same pinned group, the same top edge.
      for (const frame of close) {
        expect(frame.pinnedTiles).toBe(PINNED);
        expect(frame.gridTiles).toBe(close[0].gridTiles);
        expect(frame.gridTop).toBe(close[0].gridTop);
      }
      expect(close[0].gridTiles).toBeGreaterThan(4);
    }
    await expect(page.locator(BOX)).toHaveCount(0);
  });
});

test.describe('the end of the close zoom', () => {
  test.skip(REFERENCE, 'The screen\'s own behavior.');

  test('never draws the screen again after it has faded out', async ({ page }) => {
    test.skip(test.info().project.name !== 'desktop', 'One real-time run.');
    await stubServer(page);
    await openApp(page, staffSeed);
    await markBox(page);
    await menuButton(page).click();
    await expect(page.locator(BOX).getByText('E2E World 90')).toBeVisible();

    // Every painted frame from the Back press until the box leaves the page, on the real clock.
    await page.evaluate((selector) => {
      const w = window as unknown as { __closeFrames?: number[] };
      w.__closeFrames = [];
      const tick = () => {
        const box = document.querySelector(selector);
        if (!box) return;
        w.__closeFrames!.push(Math.round(Number(getComputedStyle(box).opacity) * 1000) / 1000);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, BOX);
    await backButton(page).click();
    await expect(page.locator(BOX)).toHaveCount(0);
    const frames = await page.evaluate(() => (window as unknown as { __closeFrames: number[] }).__closeFrames);

    const faded = frames.findIndex((opacity) => opacity < 0.05);
    expect(faded, `frames: ${frames.join(' ')}`).toBeGreaterThan(-1);
    expect(frames.slice(faded).every((opacity) => opacity < 0.05), `frames: ${frames.join(' ')}`).toBe(true);
  });
});

test.describe('a menu dialog that opens the browser', () => {
  test.skip(REFERENCE, 'The screen\'s own behavior.');

  test('leaves nothing over the browser that blocks real clicks', async ({ page }) => {
    test.skip(test.info().project.name !== 'desktop', 'Hit-testing needs one run.');
    await stubServer(page);
    await openApp(page);
    await gotoDev(page, 'mainMenu', { modal: 'importComponent' });
    const review = page.getByRole('dialog', { name: 'Import Entity' });
    await review.getByRole('button', { name: 'Open Listing' }).click();

    // A real click lands only where nothing, such as the review's pointer lock, blocks it.
    const browser = page.getByRole('region', { name: 'Community Creations' });
    await browser.getByRole('tab', { name: 'Entities' }).click();
    await expect(browser.getByRole('tab', { name: 'Entities' })).toHaveAttribute('aria-selected', 'true');
    await expect(review).toBeHidden();
  });
});

test.describe('the Community Creations loading state', () => {
  test.skip(REFERENCE, 'The screen\'s own loading state.');

  test('draws a full page of skeleton tiles, then that many cards', async ({ page }) => {
    const server = await stubServer(page);
    await openApp(page, staffSeed);
    await markBox(page);
    const release = server.hold();
    await gotoDev(page, 'mainMenu', { modal: 'community' });

    const tiles = () => sample(page, 0);
    await expect.poll(async () => (await tiles()).gridTiles).toBeGreaterThan(0);
    const loading = await tiles();
    const footer = page.locator(`${BOX} [data-results-footer]`);
    // Layout offsets, which the zoom's scale leaves alone.
    const footerPlace = () => footer.evaluate((el: HTMLElement) => ({ top: el.offsetTop, height: el.offsetHeight }));
    const loadingFooter = await footerPlace();
    const tiles$ = page.locator(`${BOX} [data-results-grid] > *`);
    const tileSize = (tile: typeof tiles$) => tile.evaluate((el: HTMLElement) => ({ width: el.offsetWidth, height: el.offsetHeight }));
    const skeleton = await tileSize(tiles$.first());
    release();
    await expect(page.locator(BOX).getByText('E2E World 90')).toBeVisible();
    await expect.poll(async () => (await tiles()).gridTiles).toBe(loading.gridTiles);
    // A skeleton tile takes a card's shape: its art and text block, not just a strip of art.
    const card = await tileSize(tiles$.filter({ hasText: 'E2E World' }).first());
    expect(skeleton.width).toBe(card.width);
    expect(skeleton.height).toBeGreaterThanOrEqual(card.height * 0.8);
    // The pager's row is held while the grid loads, so nothing above it moves when the pager shows.
    await expect(footer.getByRole('navigation')).toBeVisible();
    expect(await footerPlace()).toEqual(loadingFooter);
    // A full page: three rows of five at 1280 wide, a flat ten in portrait.
    expect(loading.gridTiles).toBe(test.info().project.name === 'mobile' ? 10 : 15);
  });

  test('holds the pinned group and a full page of skeletons while Refresh catalog reloads', async ({ page }) => {
    test.skip(test.info().project.name !== 'desktop', 'Refresh sits in the desktop header row.');
    const server = await stubServer(page);
    await openApp(page, staffSeed);
    await markBox(page);
    await menuButton(page).click();
    await expect(page.locator(BOX).getByText('E2E World 90')).toBeVisible();
    const loaded = await sample(page, 0);

    const release = server.hold();
    await page.locator(BOX).getByRole('button', { name: 'Refresh catalog' }).click();
    await expect.poll(async () => {
      const frame = await sample(page, 0);
      return frame.gridTiles > 0 && frame.cards === 0;
    }).toBe(true);
    const reloading = await sample(page, 0);
    release();

    expect(reloading.pinnedTiles).toBe(PINNED);
    expect(reloading.gridTop).toBe(loaded.gridTop);
    expect(reloading.gridTiles).toBe(loaded.gridTiles);
  });
});
