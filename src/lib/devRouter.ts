/**
 * DEV-only hash router for jumping straight to an app state during manual/preview verification —
 * so reaching a deep screen is one call, not a click-and-screenshot crawl. Hash form:
 *
 *   #dev?view=gameViewer&modal=settings&tab=prompts
 *
 * Consumers read the route via `useDevRoute()` and honor it behind their own `import.meta.env.DEV`
 * effect. `window.__fmDev.goto(...)` sets the hash imperatively (what a `preview_eval` call drives).
 *
 * Every export short-circuits when `!import.meta.env.DEV`, so production builds dead-code-eliminate the
 * body and nothing ships (same guard as `baselineTestHook.ts`).
 */
import { useCallback, useRef, useSyncExternalStore } from 'react';
import { randomUUID } from '@/lib/uuid';
import { coverData } from '@/lib/mediaImages';
import { DEV_EDITION_KEY, STEAM_BUILD } from '@/lib/featureFlags';

// A node-side test can import this module through a hook, and has no window.
const DEV = import.meta.env.DEV && typeof window !== 'undefined';

/** A parsed dev-route: the location to land on. All fields optional — absent means "leave as-is". */
export interface DevRoute {
  view?: string;
  modal?: string;
  tab?: string;
  /** Second-level tab within a tab (e.g. which prompt under Settings → Prompts). */
  subtab?: string;
  /** Third level under Settings → Prompts: which surface of the open prompt (System / User / Messages /
   *  Anatomy / Options). Its own slot because `subtab` already names the prompt. */
  surface?: string;
  /** Open the World Editor's Test Bench on this instrument. Its own slot rather than `subtab`, because
   *  the Bench sits beside the editor's tabs instead of inside one. */
  bench?: string;
  /** Start the World Editor's Authoring Tour at this step id, on a new blank world. */
  tour?: string;
  /** `expanded` opens the World Editor's desktop search as the full Find and Replace bar. */
  find?: string;
  /** `open` opens the World Editor's History popover (see `DEV_MODAL_TABS.worldEditorHistory`). */
  history?: string;
  /** Canned world+save to boot mid-game (see `devFixtures.ts`). */
  fixture?: string;
  /** On-screen diagnostic overlay to pin over the app — `viewport` is the only one so far. */
  probe?: string;
  /** Which chrome variant to land in. `simple`/`advanced` for the World Editor and Settings; `page` for
   *  Community Creations, which renders the browser as a full page instead of the app's modal; `pages`/`chat`
   *  for the game view's narration layout. */
  mode?: string;
  /** Open the landed-on surface in its full-screen shell, for surfaces that have one. */
  fullscreen?: string;
  /** Stage attached images on the game view (see `DEV_MODAL_TABS.gameViewerAttach`). */
  attach?: string;
  /** Show the Allowance Ring in this state on the game view (see `DEV_MODAL_TABS.gameViewerAllowance`). */
  allowance?: string;
  /** Pick this entity id on the full-screen Locations Canvas; `<id>:knownIn` starts in Known In mode. */
  pick?: string;
  /** Switch the dev build to a Steam-like Avatar set (see the `avatars=…` note in `devRoutes.ts`): `none` or `lockedMissing`. */
  avatars?: string;
  /** Report one GPU with this many MB of VRAM, so a build with no GPU reads shows the low-VRAM lead. */
  vram?: string;
  /** Answer this VRAM class (`low`, `ok` or `unknown`) in place of the desktop shell. */
  vramClass?: string;
  /** Open `memoryManager` on this character's diary, by name. */
  diary?: string;
  /** Save this UI Language choice on the device; `none` clears it. It holds across reloads. */
  uiLanguage?: string;
  /** `YYYY-MM-DD` (from noon) or `YYYY-MM-DDTHH:MM[:SS]`: the local time the main menu's seasonal scene starts its clock at. */
  date?: string;
  /** `steam` shows the Steam build's screens and `standard` ends it. It holds for the tab, across reloads. */
  edition?: string;
  /** A made-up downloads module (`downloadSamples.ts`), over any view and beside its `fixture`. */
  downloads?: string;
  /** Seconds into the midnight show: the New Year scene paints that one frame of the show, with no frame loop. */
  showAt?: string;
}

/** Parse the current hash into a DevRoute, or null when it isn't a `#dev` hash. */
function parseHash(hash: string): DevRoute | null {
  if (!hash.startsWith('#dev')) return null;
  const params = new URLSearchParams(hash.slice('#dev'.length).replace(/^\?/, ''));
  const route: DevRoute = {};
  const view = params.get('view');
  const modal = params.get('modal');
  const tab = params.get('tab');
  const subtab = params.get('subtab');
  const surface = params.get('surface');
  const bench = params.get('bench');
  const tour = params.get('tour');
  const find = params.get('find');
  const history = params.get('history');
  const fixture = params.get('fixture');
  const probe = params.get('probe');
  const mode = params.get('mode');
  const fullscreen = params.get('fullscreen');
  const attach = params.get('attach');
  const allowance = params.get('allowance');
  const pick = params.get('pick');
  const avatars = params.get('avatars');
  const vram = params.get('vram');
  if (vram) route.vram = vram;
  const vramClass = params.get('vramClass');
  if (vramClass) route.vramClass = vramClass;
  const diary = params.get('diary');
  if (diary) route.diary = diary;
  const uiLanguage = params.get('uiLanguage');
  if (uiLanguage) route.uiLanguage = uiLanguage;
  const date = params.get('date');
  if (date) route.date = date;
  const showAt = params.get('showAt');
  if (showAt) route.showAt = showAt;
  const downloads = params.get('downloads');
  if (downloads) route.downloads = downloads;
  const edition = params.get('edition');
  if (edition) route.edition = edition;
  if (avatars) route.avatars = avatars;
  if (allowance) route.allowance = allowance;
  if (pick) route.pick = pick;
  if (fullscreen) route.fullscreen = fullscreen;
  if (attach) route.attach = attach;
  if (probe) route.probe = probe;
  if (mode) route.mode = mode;
  if (view) route.view = view;
  if (modal) route.modal = modal;
  if (tab) route.tab = tab;
  if (subtab) route.subtab = subtab;
  if (surface) route.surface = surface;
  if (bench) route.bench = bench;
  if (tour) route.tour = tour;
  if (find) route.find = find;
  if (history) route.history = history;
  if (fixture) route.fixture = fixture;
  return route;
}

let current: DevRoute | null = DEV ? parseHash(window.location.hash) : null;
const listeners = new Set<() => void>();

if (DEV) {
  window.addEventListener('hashchange', () => {
    current = parseHash(window.location.hash);
    // The capabilities are read once at load, so another edition needs a reload.
    if (current?.edition && (current.edition === 'steam') !== STEAM_BUILD) {
      window.sessionStorage.setItem(DEV_EDITION_KEY, current.edition);
      window.location.reload();
      return;
    }
    for (const l of listeners) l();
  });
}

function subscribe(listener: () => void): () => void {
  if (!DEV) return () => {};
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The current dev-route (null outside DEV or when no `#dev` hash is set). */
export function getDevRoute(): DevRoute | null {
  return current;
}

/** React hook: the current dev-route, re-rendering on hash changes. Always null in production. */
export function useDevRoute(): DevRoute | null {
  return useSyncExternalStore(subscribe, getDevRoute, () => null);
}

/**
 * True the first time it sees a route, false on a later look at the same one, as when an effect runs again
 * because a hidden Activity shows. A route effect guarded by it acts once per route change.
 */
export function useFirstSightOfRoute(): (route: DevRoute | null) => boolean {
  const seen = useRef<DevRoute | null | undefined>(undefined);
  return useCallback((route: DevRoute | null) => {
    if (seen.current === route) return false;
    seen.current = route;
    return true;
  }, []);
}

/** Install `window.__fmDev` (goto/route/clear). Returns a cleanup; a no-op outside DEV. Call once from App. */
/**
 * Seed the `#dev` hash from `VITE_DEV_ROUTE` (the query part, e.g. `modal=designSystem`) so a launch
 * entry can land on a screen with no console call. A hash already in the URL wins.
 */
export function seedDevRouteFromEnv(query: string | undefined = import.meta.env.VITE_DEV_ROUTE): void {
  if (!DEV || !query || window.location.hash) return;
  window.location.hash = `#dev?${query.replace(/^#?dev\??/, '')}`;
}

export function installDevRouter(): () => void {
  if (!DEV) return () => {};
  seedDevRouteFromEnv();
  const w = window as unknown as { __fmDev?: Record<string, unknown> };
  // Merge (don't replace) so imperative hooks registered by mounted providers (e.g. `setImage` from
  // SettingsContext) survive regardless of effect order — child effects run before this parent effect.
  w.__fmDev = Object.assign(w.__fmDev ?? {}, {
    /** Jump to a screen/modal/tab in one call — sets the `#dev` hash the consumers react to. */
    goto(view?: string, opts?: { modal?: string; tab?: string; subtab?: string; surface?: string; bench?: string; tour?: string; find?: string; history?: string; fixture?: string; probe?: string; mode?: string; fullscreen?: boolean; attach?: string; allowance?: string; pick?: string; avatars?: string; vram?: string; vramClass?: string; uiLanguage?: string; date?: string; showAt?: string; downloads?: string; edition?: string }) {
      const params = new URLSearchParams();
      if (view) params.set('view', view);
      if (opts?.modal) params.set('modal', opts.modal);
      if (opts?.tab) params.set('tab', opts.tab);
      if (opts?.subtab) params.set('subtab', opts.subtab);
      if (opts?.surface) params.set('surface', opts.surface);
      if (opts?.bench) params.set('bench', opts.bench);
      if (opts?.tour) params.set('tour', opts.tour);
      if (opts?.find) params.set('find', opts.find);
      if (opts?.history) params.set('history', opts.history);
      if (opts?.fullscreen) params.set('fullscreen', '1');
      if (opts?.mode) params.set('mode', opts.mode);
      if (opts?.fixture) params.set('fixture', opts.fixture);
      if (opts?.attach) params.set('attach', opts.attach);
      if (opts?.allowance) params.set('allowance', opts.allowance);
      if (opts?.pick) params.set('pick', opts.pick);
      if (opts?.avatars) params.set('avatars', opts.avatars);
      if (opts?.vram) params.set('vram', opts.vram);
      if (opts?.vramClass) params.set('vramClass', opts.vramClass);
      if (opts?.uiLanguage) params.set('uiLanguage', opts.uiLanguage);
      if (opts?.date) params.set('date', opts.date);
      if (opts?.showAt) params.set('showAt', opts.showAt);
      if (opts?.downloads) params.set('downloads', opts.downloads);
      if (opts?.edition) params.set('edition', opts.edition);
      // A probe outlives the screen it was turned on over, so it carries across a goto unless replaced.
      const probe = opts?.probe ?? getDevRoute()?.probe;
      if (probe) params.set('probe', probe);
      const qs = params.toString();
      window.location.hash = qs ? `#dev?${qs}` : '#dev';
    },
    /** Pin a diagnostic overlay over whatever is on screen (`'viewport'`, `'uiLanguage'`), or drop it with no argument. */
    probe(name?: string) {
      const params = new URLSearchParams(window.location.hash.replace(/^#dev\??/, ''));
      if (name) params.set('probe', name);
      else params.delete('probe');
      const qs = params.toString();
      window.location.hash = qs ? `#dev?${qs}` : '#dev';
    },
    /** Boot straight into a running game from a canned fixture (world+save). See `devFixtures.ts`. */
    bootFixture(name: string) {
      window.location.hash = `#dev?view=gameViewer&fixture=${encodeURIComponent(name)}`;
    },
    route: () => getDevRoute(),
    clear() {
      window.location.hash = '';
    },
    /** List stored worlds as `{ id, name }`, so a world can be looked up by name before get/put. */
    async listWorlds() {
      const { default: svc } = await import('@/services/WorldStorageService');
      return (await svc.getWorldMetadata()).map(({ id, name }) => ({ id, name }));
    },
    /** Read a stored world's authored data — the same shape an export writes. */
    async getWorld(id: string) {
      const { default: svc } = await import('@/services/WorldStorageService');
      return svc.getWorldData(id);
    },
    /** Write an exported world straight into storage, replacing any world with the same id. Mirrors the
     *  import path: migrate first, then derive the record's metadata from the migrated overview. `wrapper`
     *  sets local-only record fields, such as a download link. */
    async putWorld(world: unknown, wrapper: { sourceId?: string; downloadedAt?: string } = {}) {
      const { default: svc } = await import('@/services/WorldStorageService');
      const { migrateWorld } = await import('@/lib/version');
      const data = migrateWorld(world);
      const id = (world as { id?: string }).id ?? randomUUID();
      await svc.storeWorld({
        id,
        name: data.worldOverview?.name || 'Untitled',
        description: data.worldOverview?.description || '',
        author: data.worldOverview?.author || '',
        thumbnail: coverData(data.worldOverview) || '',
        dirty: true,
        ...wrapper,
        data: data as unknown as { worldOverview: unknown; stats: unknown[]; locations: unknown[];
          entities: unknown[]; traits: unknown[]; statUpdates: unknown[] },
      });
      return id;
    },
  });
  return () => {
    delete (w as { __fmDev?: unknown }).__fmDev;
  };
}

/** DEV-only: attach an imperative helper onto `window.__fmDev` (e.g. a settings setter), so preview
 *  verification can drive app state that has no hash route. Merges into whatever the router installed;
 *  returns a cleanup. No-op (and tree-shaken) outside DEV. */
export function registerDevHook(name: string, fn: (...args: never[]) => unknown): () => void {
  if (!DEV) return () => {};
  const w = window as unknown as { __fmDev?: Record<string, unknown> };
  w.__fmDev = w.__fmDev ?? {};
  w.__fmDev[name] = fn;
  return () => {
    if (w.__fmDev) delete w.__fmDev[name];
  };
}
