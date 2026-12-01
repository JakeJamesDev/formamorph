// Storage is real (in-memory): the App's providers and the main menu open IndexedDB on mount. Must be
// imported before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { act, render } from '@testing-library/react';
import { onTestFinished, vi, type MockInstance } from 'vitest';
import { Capacitor } from '@capacitor/core';
import App from '@/App';
import AuthService from '@/services/AuthService';
import type { AuthUser } from '@/types';
import WorldStorageService, { type StoredWorldRecord } from '@/services/WorldStorageService';
import EntityStorageService, { type StoredEntityRecord } from '@/services/EntityStorageService';
import DictionaryStorageService, { type StoredDictionaryRecord } from '@/services/DictionaryStorageService';
import { DEFAULT_WORLDS, tombstoneDefaultWorld } from '@/lib/defaultWorlds';
import { acceptAgeGate, AGE_GATE_VERSION } from '@/lib/ageGate';
import { markFirstRunStepSeen } from '@/lib/firstTimeFlowStore';
import { surfaceRegistry, type Surface } from '@/lib/surface/surfaceRegistry';
import type { SurfaceRoute } from '@/lib/surface/surfaceRoute';
import { entryFlowRenders, mainMenuRenders, resetRenderCounts } from '@/test/renderCounts';

/** The hardware back listener the App registered, while it is registered. */
const back = vi.hoisted(() => ({ listener: null as (() => void) | null }));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: async (event: string, listener: () => void) => {
      if (event === 'backButton') back.listener = listener;
      return { remove: async () => { if (back.listener === listener) back.listener = null; } };
    },
    exitApp: async () => {},
  },
}));
// Every commit that renders inside the main menu counts. Both mocks bind only while this module is the
// first to import their targets, so a test file imports the harness before anything that imports the App.
vi.mock('@/views/MainMenu', async (original) =>
  (await import('@/test/renderCounts')).countMainMenuRenders(await original<typeof import('@/views/MainMenu')>()));
vi.mock('@/views/EnterWorldFlow', async (original) =>
  (await import('@/test/renderCounts')).countEntryFlowRenders(await original<typeof import('@/views/EnterWorldFlow')>()));

/** One request the stubbed `fetch` received. `path` drops the API origin for community-server calls. */
export interface FetchCall {
  method: string;
  path: string;
  body: string | null;
}

/** Answers a request the test cares about; `undefined` falls through to an empty `{ data: [] }`. */
export type FetchAnswer = (call: FetchCall) => Response | Promise<Response> | undefined;

type ServiceSpies<S> = { [K in keyof S]: S[K] extends (...args: never[]) => unknown ? MockInstance<S[K]> : never };

/** Spies on the storage services' methods, by service. */
export interface AppShellStorage {
  worlds: ServiceSpies<typeof WorldStorageService>;
  entities: ServiceSpies<typeof EntityStorageService>;
  dictionaries: ServiceSpies<typeof DictionaryStorageService>;
}

export interface AppShellOptions {
  /** Library contents stored before the App mounts. Bundled default worlds are left out. */
  worlds?: StoredWorldRecord[];
  entities?: StoredEntityRecord[];
  dictionaries?: StoredDictionaryRecord[];
  /** The signed-in account. Omit for a guest. */
  signedIn?: AuthUser;
  /** Answers for the stubbed `fetch`, consulted before the default empty answer. */
  answer?: FetchAnswer;
  /** Plant a fake update plugin, the Android bridge. A desktop bridge would make this the desktop build. */
  updateBridge?: boolean;
  /** Run as the Android app, so the hardware back button is wired. */
  android?: boolean;
  /** Bundled default worlds the launch seeds and updates for real. The rest are left out as deleted. */
  bundledWorlds?: string[];
  /** Launch as the first launch, with the welcome intro due. */
  intro?: boolean;
  /** Leave the first-run step unseen, so a first launch shows it. */
  firstRun?: boolean;
  /** Launch with the age gate unanswered on this device. */
  unattested?: boolean;
  /** The address the App launches at. */
  url?: string;
  /** Runs on the storage spies before the App mounts, to hold or change a call the launch makes. */
  beforeRender?: (storage: AppShellStorage) => void;
}

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

/** The answers that keep a player past the startup gates: the account has attested its age too. An empty
 *  list answers everything else, which the AI reachability probe reads as a reachable server. */
function defaultAnswer(call: FetchCall): Response {
  if (call.path === '/policies/age-gate') {
    return json({ accepted: true, requiredVersion: AGE_GATE_VERSION, acceptedAt: '2026-01-01T00:00:00.000Z' });
  }
  return json({ data: [] });
}

// The record App reads at launch to skip the intro.
const INTRO_SEEN_KEY = 'FORMAMORPH_introSeen';

/** Empties the library that an earlier test in the file left in the shared in-memory database. */
async function clearLibrary(): Promise<void> {
  for (const id of await WorldStorageService.getWorldIds()) await WorldStorageService.deleteWorld(id);
  for (const { id } of await EntityStorageService.getEntityMetadata({ includeHidden: true })) await EntityStorageService.deleteEntity(id);
  for (const { id } of await DictionaryStorageService.getDictionaryMetadata({ includeHidden: true })) await DictionaryStorageService.deleteDictionary(id);
}

/** Spies on every method of a storage service; the calls still run against the in-memory store. */
function spyOnService<S extends object>(service: S, own: MockInstance[]): ServiceSpies<S> {
  const spies: Record<string, MockInstance> = {};
  for (const name of Object.getOwnPropertyNames(Object.getPrototypeOf(service))) {
    if (name === 'constructor') continue;
    const value = (service as Record<string, unknown>)[name];
    if (typeof value === 'function') own.push(spies[name] = vi.spyOn(service as Record<string, () => unknown>, name));
  }
  return spies as ServiceSpies<S>;
}

/** The Android update plugin as Capacitor publishes it, with every call recorded. */
function fakeUpdatePlugin() {
  return {
    pending: vi.fn(async () => ({ version: null as string | null })),
    download: vi.fn(async (_opts: { url: string; sha512Url: string; version: string }) => {}),
    apply: vi.fn(async () => ({})),
    addListener: vi.fn(async (_event: string, _cb: (data: never) => void) => ({ remove: async () => {} })),
  };
}

/**
 * Render the real App on the main menu, past the intro and the startup gates, with services faked at their
 * edges (`src/test/README.md`). The calling file mocks `@/views/VRMViewer`.
 */
export async function renderAppShell(options: AppShellOptions = {}) {
  // First: deleting a bundled world records it as deleted, which the clear below forgets.
  await clearLibrary();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', options.url ?? '/');
  // The dev router reads its hash on load and on hashchange.
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  if (!options.intro) localStorage.setItem(INTRO_SEEN_KEY, '1');
  if (!options.firstRun) markFirstRunStepSeen();
  if (!options.unattested) acceptAgeGate();
  DEFAULT_WORLDS.forEach(({ id }) => { if (!options.bundledWorlds?.includes(id)) tombstoneDefaultWorld(id); });

  AuthService.token = options.signedIn ? 'test-token' : null;
  AuthService.currentUser = options.signedIn ?? null;
  if (options.signedIn) {
    localStorage.setItem('authToken', 'test-token');
    localStorage.setItem('currentUser', JSON.stringify(options.signedIn));
  }

  const fetchLog: FetchCall[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const call: FetchCall = {
      method: (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase(),
      path: url.startsWith(AuthService.API_URL) ? url.slice(AuthService.API_URL.length) : url,
      body: typeof init?.body === 'string' ? init.body : null,
    };
    fetchLog.push(call);
    return (await options.answer?.(call)) ?? defaultAnswer(call);
  }));

  for (const world of options.worlds ?? []) await WorldStorageService.storeWorld(world);
  for (const entity of options.entities ?? []) await EntityStorageService.storeEntity(entity);
  for (const dictionary of options.dictionaries ?? []) await DictionaryStorageService.storeDictionary(dictionary);

  const ownSpies: MockInstance[] = [];
  const storage: AppShellStorage = {
    worlds: spyOnService(WorldStorageService, ownSpies),
    entities: spyOnService(EntityStorageService, ownSpies),
    dictionaries: spyOnService(DictionaryStorageService, ownSpies),
  };

  const update = options.updateBridge ? fakeUpdatePlugin() : null;
  const capacitor = window.Capacitor as { isPluginAvailable: (name: string) => boolean; Plugins: Record<string, unknown> };
  const hadPlugin = 'FormamorphUpdate' in capacitor.Plugins;
  const publishedPlugin = capacitor.Plugins.FormamorphUpdate;
  if (update) {
    const available = capacitor.isPluginAvailable.bind(capacitor);
    ownSpies.push(vi.spyOn(capacitor, 'isPluginAvailable').mockImplementation((name) => name === 'FormamorphUpdate' || available(name)));
    capacitor.Plugins.FormamorphUpdate = update;
  }

  back.listener = null;
  if (options.android) ownSpies.push(vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true));

  onTestFinished(() => {
    vi.unstubAllGlobals();
    for (const spy of ownSpies) spy.mockRestore();
    AuthService.token = null;
    AuthService.currentUser = null;
    localStorage.clear();
    window.history.replaceState(null, '', '/');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    if (hadPlugin) capacitor.Plugins.FormamorphUpdate = publishedPlugin;
    else delete capacitor.Plugins.FormamorphUpdate;
  });

  options.beforeRender?.(storage);
  const view = render(<App />);
  resetRenderCounts();

  return {
    ...view,
    /** Every request the stubbed `fetch` received, oldest first. */
    fetchLog,
    /** The requests whose path starts with `prefix`. Other origins keep their full URL. */
    requests: (prefix: string) => fetchLog.filter((call) => call.path.startsWith(prefix)),
    /** Spies on the storage services' methods, by service. */
    storage,
    /** The fake update plugin, or null without `updateBridge`. */
    update,
    /** Ask for a surface through the Settings request the help window's Take Me There sends. */
    requestSurface: (route: SurfaceRoute) => {
      const hooks = (window as { __fmDev?: { requestSurface?: (route: SurfaceRoute) => void } }).__fmDev;
      if (!hooks?.requestSurface) throw new Error('The App has not installed its surface request hook yet');
      act(() => hooks.requestSurface!(route));
    },
    /** Press the Android back button. Needs `android`. */
    pressBack: () => {
      const listener = back.listener;
      if (!listener) throw new Error('No back listener: render with android: true');
      act(() => listener());
    },
    /** What the surface registry holds now. */
    surfaces: (): Surface => surfaceRegistry.get(),
    /** Commits that rendered inside the main menu since the last reset. Reset right before the measured act. */
    menuRenders: mainMenuRenders,
    /** Commits that rendered inside the world-entry flow since the last reset. */
    entryFlowRenders,
    resetRenderCounts,
    /** Flush every pending update, idle and hidden work included, through a few macrotasks. */
    settle: () => act(async () => {
      for (let tick = 0; tick < 3; tick++) await new Promise((resolve) => setTimeout(resolve, 0));
    }),
  };
}
