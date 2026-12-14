/**
 * Character Mentions on this device: picks a model (Q40), keeps its files cached through the Coref Model Store,
 * loads it into the Coref Host, and reads finished passages. One controller per app; the UI and the turn
 * runner read its state.
 */
import { i18n } from '@/i18n/instance';
import { CorefModelLostError, type CorefCluster, type CorefDevice, type CorefModelFiles } from './corefClient';
import { entrySize, parseCorefManifest, type CorefManifest, type CorefManifestEntry, type CorefModelId } from './corefManifest';
import {
  downloadEntry, isEntryCached, pruneCache, readEntryFiles, storedBytes, type CorefDownloadProgress, type CorefStoreDeps,
} from './corefModelStore';
import { boundedClusters, readPassageMentions, type MentionCast, type MentionReading, type MentionSceneContext } from './mentionReading';
import type { CharacterMentionsModel } from '@/contexts/settingsDefaults';
import { PROBE_PASSAGE } from './probePassage';

export type CorefModelChoice = CharacterMentionsModel;

/** The settings the device follows. `blocked` is a non-English AI Language: the feature stops but keeps its files. */
export interface CharacterMentionsSettings {
  enabled: boolean;
  choice: CorefModelChoice;
  blocked: boolean;
}

/** The probe limit for the big model on a 300-token passage (Q19). */
export const PROBE_LIMIT_MS = 300;

export type CharacterMentionsStatus = 'off' | 'downloading' | 'ready' | 'error';

/**
 * What the controller does beside its status. `open` reads the model that is already on the device. `first`,
 * `update` and `switch` download: the only model, a newer version of the present one, or the one the player
 * picked instead of it. The present model reads passages during an update and a switch.
 */
export type CharacterMentionsWork = 'open' | 'first' | 'update' | 'switch';

export interface CharacterMentionsState {
  status: CharacterMentionsStatus;
  work: CharacterMentionsWork | null;
  /** The choice that a canceled switch returns to; null in every other work, and once the new model is in. */
  returnTo: CorefModelChoice | null;
  /** Bytes of the running download; null while preparing or between downloads. */
  progress: CorefDownloadProgress | null;
  error: string | null;
  /** The model that reads passages once ready. */
  model: CorefModelId | null;
  version: number | null;
  /** The size of that model, in bytes. */
  size: number | null;
}

/** The host the controller loads models into; the worker client in the app, a fake in tests. */
export interface CorefHostPort {
  load(files: CorefModelFiles, device: CorefDevice): Promise<void>;
  resolve(text: string, signal?: AbortSignal): Promise<CorefCluster[]>;
  dispose(): Promise<void>;
}

export interface CharacterMentionsDeps {
  manifestUrl: string;
  store: CorefStoreDeps;
  host: CorefHostPort;
  hasWebGpu: () => Promise<boolean>;
  now: () => number;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}

/** What this device keeps between sessions: the loaded entry, the probe verdict and the versions not to download. */
const ACTIVE_KEY = 'FORMAMORPH_corefActive';
const PROBE_KEY = 'FORMAMORPH_corefProbe';
const SKIPPED_KEY = 'FORMAMORPH_corefSkipped';

interface ProbeRecord {
  bigVersion: number;
  passed: boolean;
}

/** Per model, the version whose update the player canceled. */
type SkippedVersions = Partial<Record<CorefModelId, number>>;

/** One finished passage's reading, with the model that made it. */
export interface PassageReading {
  model: CorefModelId;
  version: number;
  reading: MentionReading;
  /** The host's clusters, as character spans, and the entity each one's vote named. */
  clusters: CorefCluster[];
  clusterEntities: (string | null)[];
}

export interface CharacterMentions {
  getState(): CharacterMentionsState;
  subscribe(listener: () => void): () => void;
  /** Bring the device in line with the settings. */
  sync(settings: CharacterMentionsSettings): void;
  /** Run the last sync again after an error. */
  retry(): void;
  /** Stop a running update, delete its files, and leave that version alone until a newer one comes out. */
  skipUpdate(): void;
  /** Turn the model off and delete its files, whatever the settings say. Rejects when the files could not go. */
  deleteFiles(): Promise<void>;
  /** The bytes of every model file on the device, parts of an unfinished download included. */
  storedBytes(): Promise<number>;
  /** Forget the probe verdict, so the next Auto sync probes again. */
  forgetProbe(): void;
  /** The download size of what Auto or the choice would fetch first, in bytes; null when the manifest is unreachable. */
  plannedSize(choice: CorefModelChoice): Promise<number | null>;
  /** The reading of one finished passage, or null when the feature is not ready. An aborted `signal` drops a
   *  read that has not started. */
  readPassage(text: string, cast: MentionCast, scene: MentionSceneContext, signal?: AbortSignal): Promise<PassageReading | null>;
}

const off: CharacterMentionsState = {
  status: 'off', work: null, returnTo: null, progress: null, error: null, model: null, version: null, size: null,
};

const readyState = (entry: CorefManifestEntry): CharacterMentionsState => ({
  ...off, status: 'ready', model: entry.model, version: entry.version, size: entrySize(entry),
});

class Superseded extends Error {}

/** The entry a choice downloads first, and whether the probe must run on it (Q40). */
function firstPick(list: CorefManifest, choice: CorefModelChoice, gpu: boolean, probe: ProbeRecord | null): { entry: CorefManifestEntry; probe: boolean } {
  if (choice !== 'auto') {
    const entry = list[choice];
    if (!entry) throw new Error(i18n.t(($) => $.game.characterMentions.modelNotAvailable));
    return { entry, probe: false };
  }
  const { big, small } = list;
  if (!big || !gpu || !small) {
    const entry = (gpu ? big : undefined) ?? small ?? big;
    if (!entry) throw new Error(i18n.t(($) => $.game.characterMentions.noModelAvailable));
    return { entry, probe: false };
  }
  if (probe?.bigVersion === big.version) return { entry: probe.passed ? big : small, probe: false };
  return { entry: big, probe: true };
}

export function createCharacterMentions(deps: CharacterMentionsDeps): CharacterMentions {
  let state = off;
  const listeners = new Set<() => void>();
  let generation = 0;
  let abort: AbortController | null = null;
  let last: CharacterMentionsSettings | null = null;
  let loaded: CorefManifestEntry | null = null;
  let manifestCache: Promise<CorefManifest> | null = null;
  // The last choice whose model was on the device, for a switch the player cancels.
  let settledChoice: CorefModelChoice | null = null;
  // A canceled download left files that the run for the present model deletes.
  let dropPartial = false;
  // What the running update can download. An Auto update can end in the other model.
  let offers: CorefManifestEntry[] = [];
  // Runs one after another, so two loads never share the worker.
  let queue: Promise<void> = Promise.resolve();

  const set = (next: Partial<CharacterMentionsState>) => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  };

  const readJson = <T>(key: string): T | null => {
    try {
      const raw = deps.storage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  };
  const writeJson = (key: string, value: unknown) => {
    try {
      deps.storage.setItem(key, JSON.stringify(value));
    } catch { /* storage full or blocked: the next session decides again */ }
  };
  const remove = (key: string) => {
    try {
      deps.storage.removeItem(key);
    } catch { /* blocked storage holds nothing to remove */ }
  };

  const fetchManifest = async (signal?: AbortSignal): Promise<CorefManifest> => {
    const response = await deps.store.fetch(deps.manifestUrl, { signal, cache: 'no-store' });
    if (!response.ok) throw new Error(i18n.t(($) => $.game.characterMentions.manifestUnreachable, { status: response.status }));
    return parseCorefManifest(await response.json(), new URL(deps.manifestUrl, globalThis.location?.href).href);
  };
  const manifest = (signal?: AbortSignal): Promise<CorefManifest> => {
    manifestCache ??= fetchManifest(signal).catch((error: unknown) => {
      manifestCache = null;
      throw error;
    });
    return manifestCache;
  };

  const unload = async () => {
    if (!loaded) return;
    loaded = null;
    await deps.host.dispose().catch(() => {});
  };

  const run = async (gen: number, choice: CorefModelChoice) => {
    const signal = abort?.signal;
    const check = () => {
      if (gen !== generation) throw new Superseded();
    };
    const gpu = await deps.hasWebGpu();
    check();
    const load = async (entry: CorefManifestEntry) => {
      const files = await readEntryFiles(entry, deps.store);
      check();
      await deps.host.load(files, gpu ? 'webgpu' : 'wasm');
      loaded = entry;
      check();
    };
    const same = (a: CorefManifestEntry | null, b: CorefManifestEntry) => a?.model === b.model && a.version === b.version;

    // Start from the cache, so a session opens without the network.
    const active = readJson<CorefManifestEntry>(ACTIVE_KEY);
    const probe = readJson<ProbeRecord>(PROBE_KEY);
    const skipped = readJson<SkippedVersions>(SKIPPED_KEY) ?? {};
    let present = active && (await isEntryCached(active, deps.store)) ? active : null;
    check();
    // Without a verdict, Auto stays on the present model once the player refused the big one.
    const untried: CorefModelId | null = gpu ? (skipped.big && present ? present.model : null) : 'small';
    const autoModel: CorefModelId | null = probe ? (probe.passed ? 'big' : 'small') : untried;
    const picks = (by: CorefModelChoice, model: CorefModelId) => by === model || (by === 'auto' && autoModel === model);
    // The present model reads on while another one downloads.
    const cached = present && picks(choice, present.model) ? present : null;
    if (present && !same(loaded, present)) {
      try {
        await load(present);
      } catch (error) {
        check();
        // Only the model the choice names has to open.
        if (cached) throw error;
        present = null;
      }
    }
    if (present) {
      if (cached) settledChoice = choice;
      const returnTo = settledChoice && picks(settledChoice, present.model) ? settledChoice : present.model;
      set({ ...readyState(present), ...(!cached && { work: 'switch', returnTo }) });
      if (cached && dropPartial) await pruneCache(cached, deps.store).catch(() => {});
      check();
    } else {
      set({ ...off, status: 'downloading', work: 'first' });
    }
    dropPartial = false;
    const fetchEntry = async (entry: CorefManifestEntry) => {
      if (cached) set({ work: 'update' });
      await downloadEntry(entry, deps.store, (progress) => {
        if (gen === generation) set({ progress });
      }, signal);
      check();
      // The load and the probe follow; the row reads "Preparing…" until ready.
      set({ progress: null });
    };

    try {
      manifestCache = null;
      const list = await manifest(signal);
      check();
      // In place of a version the player canceled: the present one, or nothing for Auto to pick.
      const offered = (entry?: CorefManifestEntry) => {
        if (!entry || !present || entry.version > (skipped[entry.model] ?? 0)) return entry;
        if (entry.model === present.model) return present;
        return choice === 'auto' ? undefined : entry;
      };
      const offer = { ...list, big: offered(list.big), small: offered(list.small) };
      const { entry, probe: mustProbe } = firstPick(offer, choice, gpu, probe);
      let target = entry;
      offers = [target, ...(mustProbe ? [offer.small!] : [])].filter((each) => !same(present, each));
      let verdict: ProbeRecord | null = null;
      if (mustProbe) {
        // The probe needs the big model on the device (Q40).
        if (!same(present, target)) await fetchEntry(target);
        if (!same(loaded, target)) await load(target);
        await deps.host.resolve(PROBE_PASSAGE); // the first run compiles the graphs
        check();
        const start = deps.now();
        await deps.host.resolve(PROBE_PASSAGE);
        const passed = deps.now() - start < PROBE_LIMIT_MS;
        check();
        verdict = { bigVersion: target.version, passed };
        // An update stores its verdict once it is in: a canceled one leaves Auto on the present model.
        if (!cached) writeJson(PROBE_KEY, verdict);
        if (!passed) target = offer.small!;
      }
      if (!same(loaded, target) || !(present && same(present, target))) {
        await fetchEntry(target);
        if (!same(loaded, target)) await load(target);
      }
      // The new model is in, so Cancel has nothing to return to.
      set({ returnTo: null });
      if (verdict) writeJson(PROBE_KEY, verdict);
      writeJson(ACTIVE_KEY, target);
      settledChoice = choice;
      await pruneCache(target, deps.store);
      check();
      set(readyState(target));
    } catch (error) {
      check();
      if (!cached) throw error;
      // A failed update, or no network, keeps the cached model reading (US52).
      console.warn('Character Mentions kept the cached model', error);
      if (!same(loaded, cached)) await load(cached);
      set(readyState(cached));
    }
  };

  /** Deletes every file. The records go only after the files, so a failed delete runs again at the next start. */
  const removeAll = async () => {
    await pruneCache(null, deps.store);
    remove(ACTIVE_KEY);
    remove(SKIPPED_KEY);
    settledChoice = null;
  };

  const sync: CharacterMentions['sync'] = (settings) => {
    const previous = last;
    last = settings;
    const gen = ++generation;
    abort?.abort();
    abort = new AbortController();
    if (!settings.enabled || settings.blocked) {
      set(off);
      // Turning it off deletes the files; a delete an earlier session never finished runs at this start.
      const removeFiles = !settings.enabled && (!!previous?.enabled || readJson(ACTIVE_KEY) !== null);
      queue = queue.then(async () => {
        if (gen !== generation) return;
        await unload();
        if (removeFiles) await removeAll().catch(() => {});
      });
      return;
    }
    if (state.work === 'switch' && previous?.choice !== settings.choice) dropPartial = true;
    if (state.status === 'ready') set({ work: null, returnTo: null, progress: null });
    else set({ ...off, status: 'downloading', work: readJson(ACTIVE_KEY) ? 'open' : 'first' });
    queue = queue.then(() => run(gen, settings.choice)).catch((error: unknown) => {
      if (gen !== generation || error instanceof Superseded) return;
      set({ ...off, status: 'error', error: error instanceof Error ? error.message : String(error) });
    });
  };

  // Every read that lost the model waits on the same reload.
  let recovering: Promise<void> | null = null;
  const recover = (lost: CorefManifestEntry): Promise<void> => {
    recovering ??= queue = queue.then(async () => {
      // A sync that ran first may have switched the model or turned the feature off.
      if (loaded !== lost || !last?.enabled || last.blocked) return;
      try {
        await deps.host.load(await readEntryFiles(lost, deps.store), (await deps.hasWebGpu()) ? 'webgpu' : 'wasm');
      } catch (error) {
        loaded = null;
        set({ ...off, status: 'error', error: error instanceof Error ? error.message : String(error) });
      }
    }).finally(() => { recovering = null; });
    return recovering;
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    sync,
    retry() {
      if (last) sync(last);
    },
    skipUpdate() {
      if (state.work !== 'update' || !last) return;
      const versions = Object.fromEntries(offers.map(({ model, version }) => [model, version]));
      writeJson(SKIPPED_KEY, { ...readJson<SkippedVersions>(SKIPPED_KEY), ...versions } satisfies SkippedVersions);
      dropPartial = true;
      sync(last);
    },
    deleteFiles() {
      sync({ choice: 'auto', blocked: false, ...last, enabled: false });
      const done = queue.then(async () => {
        await unload();
        await removeAll();
      });
      queue = done.catch(() => {});
      return done;
    },
    async storedBytes() {
      // Turning the model off queues its delete, so a count waits for that.
      if (state.status === 'off') await queue;
      return storedBytes(deps.store);
    },
    forgetProbe() {
      remove(PROBE_KEY);
    },
    async plannedSize(choice) {
      try {
        // A sync aborts the manifest request it started, so ask again without its signal.
        const list = await manifest().catch(() => manifest());
        return entrySize(firstPick(list, choice, await deps.hasWebGpu(), readJson<ProbeRecord>(PROBE_KEY)).entry);
      } catch {
        return null;
      }
    },
    async readPassage(text, cast, scene, signal) {
      const asked = loaded;
      if (state.status !== 'ready' || !asked) return null;
      const resolved = await deps.host.resolve(text, signal).catch(async (error: unknown) => {
        if (!(error instanceof CorefModelLostError)) throw error;
        await recover(asked);
        return state.status === 'ready' && loaded ? deps.host.resolve(text, signal) : null;
      });
      // A read that waited behind a model switch was made by the new model.
      const entry = loaded;
      if (!resolved || !entry) return null;
      const clusters = boundedClusters(text, resolved);
      const { reading, clusterEntities } = readPassageMentions(text, clusters, cast, scene);
      return { model: entry.model, version: entry.version, reading, clusters, clusterEntities };
    },
  };
}
