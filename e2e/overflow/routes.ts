import type { Page } from '@playwright/test';
import type { SurfaceSteps } from '../../src/lib/surface/surfaceRoute';
import { gotoDev, openApp, openPromptEditor, type DevRouter } from '../app';

/** One screen the check opens: the steps the surface ledger gives for it. */
export interface Route extends Omit<SurfaceSteps, 'target'> {
  /** A surface id that opens the route. */
  id: string;
  /** The surface the route lands on, as the report names it. */
  screen: string;
  /** The dev-router modal that hosts the route: its dialog, or the dialog its first tab belongs to. */
  modal: string | null;
  /** The help window opens it, and the window reports no surface. */
  helpWindow: boolean;
}

/** What a screen needs before it shows: stored settings, or steps through the app. */
interface ScreenSetup {
  seed?: Record<string, unknown>;
  /** Steps that find controls by their English names, taken before the language switch. */
  prepare?: (page: Page) => Promise<void>;
  /** Steps taken in the language, just before the screen opens. */
  before?: (page: Page) => Promise<void>;
  /** Dev-router parameters added to the screen's own, such as a fixture. */
  params?: Record<string, string>;
}

const STAGED = { FORMAMORPH_thinkingMode: 'staged' };

/** Screens that Settings hides until a feature is on. */
const SCREEN_SETUP: Record<string, ScreenSetup> = {
  'settingsPrompts.thinking': { seed: { FORMAMORPH_thinkingMode: 'precall' } },
  'settingsPrompts.director': { seed: STAGED },
  'settingsPrompts.character': { seed: STAGED },
  'settingsPrompts.storyboard': { seed: STAGED },
  'settingsPrompts.diary': { seed: { ...STAGED, FORMAMORPH_characterDiaries: true } },
  'settingsPrompts.discover': { seed: { FORMAMORPH_describeCharacters: true } },
  'settingsPrompts.timepassed': { seed: { FORMAMORPH_aiClock: true } },
  'settingsPrompts.timeopening': { seed: { FORMAMORPH_aiClock: true } },
  // A built-in preset has no overview.
  'settingsPromptPreset.overview': { prepare: (page) => openPromptEditor(page) },
  // Narration has no User editor; Choices has one.
  'settingsPromptSurfaces.user': { params: { subtab: 'choices' } },
  // The review queue needs a reviewer.
  'corrections.review': { params: { fixture: 'corrections' } },
  // Only the desktop build lists the built-in engine; only the preset list sees the stand-in bridge.
  'settingsEndpoints.engine': {
    before: (page) => page.evaluate(() => {
      Object.defineProperty(window, 'formamorphDesktop', {
        configurable: true,
        get: () => (new Error().stack?.includes('builtinTextPresets') ? {} : undefined),
      });
    }),
  },
  // The docs index it reads loads when the help window first opens.
  formaquestionAiContext: {
    before: async (page) => {
      await gotoDev(page, 'mainMenu', { modal: 'formaquestion' });
      await page.locator('#formaquestion-window').waitFor();
    },
  },
};

/** One route per distinct set of steps, read from the app's own surface ledger. */
export async function readRoutes(page: Page): Promise<Route[]> {
  return page.evaluate(async () => {
    // Held in variables, so TypeScript does not resolve the dev server's module paths.
    const mapPath = '/src/lib/docs/surfaceMap.ts';
    const routePath = '/src/lib/surface/surfaceRoute.ts';
    const devPath = '/src/lib/devRoutes.ts';
    type Ledger = typeof import('../../src/lib/surface/surfaceRoute');
    const map = (await import(/* @vite-ignore */ mapPath)) as typeof import('../../src/lib/docs/surfaceMap');
    const { resolveSurface, opensInHelpWindow } = (await import(/* @vite-ignore */ routePath)) as Ledger;
    const { DEV_MODALS } = (await import(/* @vite-ignore */ devPath)) as typeof import('../../src/lib/devRoutes');
    const modals: ReadonlySet<string> = new Set(DEV_MODALS);
    const routes = new Map<string, Route>();
    for (const id of map.SURFACE_IDS) {
      const steps = map.SURFACE_EXCLUSIONS[id] ? null : resolveSurface(id);
      if (!steps) continue;
      const key = JSON.stringify(steps);
      if (routes.has(key)) continue;
      const ledger = steps.tabs[0]?.split('.')[0];
      const modal = steps.dialog ?? (ledger && modals.has(ledger) ? ledger : null);
      const screen = steps.tabs.at(-1) ?? steps.dialog ?? steps.view ?? id;
      routes.set(key, { ...steps, id, screen, modal, helpWindow: opensInHelpWindow(steps) });
    }
    return [...routes.values()];
  });
}

/** The dev-router parameters for a route's steps. Two ledgers have their own slot; a second tab is the subtab. */
function routeParams(route: Route): { view: string } & Record<string, string> {
  const params: { view: string } & Record<string, string> = { view: route.view ?? 'mainMenu' };
  if (route.modal) params.modal = route.modal;
  for (const tab of route.tabs) {
    const [ledger, value] = tab.split('.');
    if (ledger === 'settingsPromptSurfaces') params.surface = value;
    else if (ledger === 'worldEditorBench') params.bench = value;
    else params[params.tab ? 'subtab' : 'tab'] = value;
  }
  if (route.view === 'gameViewer') params.fixture = 'whiteRoom';
  return { ...params, ...SCREEN_SETUP[route.screen]?.params };
}

/** What the surface registry shows, for the report. */
function shownSurface(page: Page): Promise<string> {
  return page.evaluate(() => JSON.stringify((window as unknown as { __fmDev?: DevRouter }).__fmDev?.surface() ?? null));
}

/**
 * Waits until the surface registry lists the route's screen; false on timeout. The help window reports no
 * surface, so its own screens count once it shows. AI Context is a dialog over it and reports itself.
 */
async function reached(page: Page, route: Route, timeout: number): Promise<boolean> {
  const windowCounts = route.helpWindow && route.dialog !== 'formaquestionAiContext';
  return page.waitForFunction(([target, byWindow]) => {
    // A fresh load installs the dev hooks a moment after the page starts.
    const now = (window as unknown as { __fmDev?: DevRouter }).__fmDev?.surface();
    if (!now) return false;
    if (now.screen === target || now.dialog === target || now.tabs.includes(target)) return true;
    return byWindow && document.getElementById('formaquestion-window') !== null;
  }, [route.screen, windowCounts] as const, { timeout }).then(() => true, () => false);
}

/**
 * Opens one route on a fresh page in the language, by Take Me There, then by a fresh load of its dev-router
 * hash. Null once open, else what the app showed.
 */
export async function openRoute(page: Page, language: string, route: Route): Promise<string | null> {
  // The AI endpoint the seed names answers its probe, so no setup gate covers the game view.
  await page.route('http://127.0.0.1:9/**', (r) => r.fulfill({ json: { object: 'list', data: [{ id: 'e2e-model', object: 'model' }] } }));
  // One stuck screen fails alone instead of holding the run to its timeout.
  page.setDefaultTimeout(30_000);
  const setup = SCREEN_SETUP[route.screen] ?? {};
  const url = route.view === 'gameViewer' ? '/#dev?view=gameViewer&fixture=whiteRoom' : '/';
  if (setup.prepare) {
    // Setup steps find controls by their English names, so they run before the language switch.
    await openApp(page, { ...setup.seed, FORMAMORPH_uiLanguage: 'en' }, { url });
    await setup.prepare(page);
    // Init scripts run in order on each load, so this one overrides the English seed.
    await page.addInitScript((tag) => localStorage.setItem('FORMAMORPH_uiLanguage', tag), language);
    await page.goto('about:blank');
    await page.goto(url);
  } else {
    await openApp(page, { ...setup.seed, FORMAMORPH_uiLanguage: language }, { url });
  }
  await expectLanguage(page, language);
  if (route.view === 'gameViewer') {
    await page.waitForFunction(() => (window as unknown as { __fmDev: DevRouter }).__fmDev.surface().screen === 'gameViewer');
  }
  await setup.before?.(page);
  if (route.helpWindow) {
    // The window keeps what it loaded only on the live page.
    const { view, ...opts } = routeParams(route);
    await gotoDev(page, view, opts);
  } else {
    await page.evaluate((id) => (window as unknown as { __fmDev: DevRouter }).__fmDev.requestSurface({ id }), route.id);
  }
  if (!await reached(page, route, route.helpWindow ? 20_000 : 5_000)) {
    if (route.helpWindow) return shownSurface(page);
    await page.goto('about:blank');
    await page.goto(`/#dev?${new URLSearchParams(routeParams(route))}`);
    if (!await reached(page, route, 20_000)) return shownSurface(page);
  }
  await settle(page);
  return null;
}

/** Throws when the app does not show the language. */
export async function expectLanguage(page: Page, language: string): Promise<void> {
  try {
    await page.waitForFunction((tag) => document.documentElement.lang === tag, language, { timeout: 10_000 });
  } catch {
    const shown = await page.evaluate(() => document.documentElement.lang);
    throw new Error(`The app shows "${shown}", not "${language}". Is "${language}" a shipped UI Language in this build?`);
  }
}

/** Waits for fonts and for the page to stop changing, at most a few seconds. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      let quiet = setTimeout(done, 400);
      const cap = setTimeout(done, 4000);
      const observer = new MutationObserver(() => { clearTimeout(quiet); quiet = setTimeout(done, 400); });
      observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
      function done() { clearTimeout(quiet); clearTimeout(cap); observer.disconnect(); resolve(); }
    });
  });
}
