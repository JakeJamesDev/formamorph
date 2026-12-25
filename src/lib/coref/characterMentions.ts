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
 * What the controller does beside its status. `open` starts or tests a model that is already on the device, or
 * still looks for what a new choice needs. `first`, `update` and `switch` download: the only model, a newer version
 * of the present one, or the one the player picked instead of it. They last until the model that arrived works.
 * While the status is ready, the present model reads passages during all of them.
 */
export type CharacterMentionsWork = 'open' | 'first' | 'update' | 'switch';

/** What failed: the `download`, or the `start` of a model whose files are all on the device. */
export type CharacterMentionsFailure = 'download' | 'start';

export interface CharacterMentionsState {
  status: CharacterMentionsStatus;
  work: CharacterMentionsWork | null;
  /** The choice before a running or failed switch, also while no model reads. Null once the new model is in. */
  returnTo: CorefModelChoice | null;
  /** Bytes of the running download; null while preparing or between downloads. */
  progress: CorefDownloadProgress | null;
  /** The last failure. With the status ready, a switch failed and the earlier model reads on. */
  error: string | null;
  /** Set with `error`. */
  failed: CharacterMentionsFailure | null;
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
  /** Whether a model is loaded now. A worker that crashed between two reads holds none. */
  isLoaded(): boolean;
}

export interface CharacterMentionsDeps {
  manifestUrl: string;
  store: CorefStoreDeps;
  host: CorefHostPort;
  hasWebGpu: () => Promise<boolean>;
  now: () => number;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}

/** What this device keeps between sessions: the loaded entry, the probe verdict, the versions not to download, and
 *  the entry that arrived but did not start. */
const ACTIVE_KEY = 'FORMAMORPH_corefActive';
const PROBE_KEY = 'FORMAMORPH_corefProbe';
const SKIPPED_KEY = 'FORMAMORPH_corefSkipped';
const UNSTARTED_KEY = 'FORMAMORPH_corefUnstarted';

interface ProbeRecord {
  bigVersion: number;
  /** False for a big model that is too slow, and for one that does not work here. */
  passed: boolean;
  /** A newer version that does not work here. It decides once `bigVersion` is no longer on the device. */
  broken?: number;
}

/** How the big model did in Auto's speed test. A broken one does not load or does not read. */
type SpeedTest = 'fast' | 'slow' | 'broken';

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
  /** Forget the probe verdict, so the next Auto sync probes again. A switch from Auto keeps it, so going back
   *  downloads nothing. */
  forgetProbe(): void;
  /** The download size of what Auto or the choice would fetch first, in bytes; null when the manifest is unreachable. */
  plannedSize(choice: CorefModelChoice): Promise<number | null>;
  /** Resolves once every queued run and model reload has ended, those queued meanwhile included. */
  whenIdle(): Promise<void>;
  /** The reading of one finished passage, or null when the feature is not ready. An aborted `signal` drops a
   *  read that has not started. */
  readPassage(text: string, cast: MentionCast, scene: MentionSceneContext, signal?: AbortSignal): Promise<PassageReading | null>;
}

const off: CharacterMentionsState = {
  status: 'off', work: null, returnTo: null, progress: null, error: null, failed: null, model: null, version: null, size: null,
};

const readyState = (entry: CorefManifestEntry): CharacterMentionsState => ({
  ...off, status: 'ready', model: entry.model, version: entry.version, size: entrySize(entry),
});

class Superseded extends Error {}

const same = (a: CorefManifestEntry | null, b: CorefManifestEntry) => a?.model === b.model && a.version === b.version;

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
  // The model that reads passages. Each load makes a new object, so a read can tell that its model is gone.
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
  // The last sync whose run ended. A later one still loads what it needs.
  let settledGeneration = 0;
  // True while a run only downloads, so one reload may use the worker beside it.
  let workerFree = false;
  let reloading: Promise<void> | null = null;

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

  /** Puts the model into the host, in place of any other. `start` runs right before. */
  const loadIntoHost = async (entry: CorefManifestEntry, gpu: boolean, start?: () => void) => {
    const files = await readEntryFiles(entry, deps.store);
    start?.();
    await deps.host.load(files, gpu ? 'webgpu' : 'wasm');
    loaded = { ...entry };
    if (same(readJson<CorefManifestEntry>(UNSTARTED_KEY), entry)) remove(UNSTARTED_KEY);
  };

  /** Auto's verdict, with `present` on the device. */
  const readProbe = (present: CorefManifestEntry | null): ProbeRecord | null => {
    const probe = readJson<ProbeRecord>(PROBE_KEY);
    return probe?.broken && present?.model !== 'big' ? { bigVersion: probe.broken, passed: false } : probe;
  };

  /** The model that arrived for this choice but did not start. */
  const unstartedFor = (choice: CorefModelChoice): CorefManifestEntry | null => {
    const entry = readJson<CorefManifestEntry>(UNSTARTED_KEY);
    return entry && (choice === 'auto' || choice === entry.model) ? entry : null;
  };

  const messageOf = (error: unknown) => {
    if (error instanceof CorefModelLostError) return i18n.t(($) => $.game.characterMentions.modelStopped);
    return error instanceof Error ? error.message : String(error);
  };

  type Failure = Pick<CharacterMentionsState, 'error' | 'failed'>;

  /** What to show for an error while `entry` was on its way in. */
  const failureOf = async (error: unknown, entry: CorefManifestEntry | null): Promise<Failure> => ({
    error: messageOf(error),
    failed: entry && (await isEntryCached(entry, deps.store).catch(() => false)) ? 'start' : 'download',
  });

  /** Shows the failure with no model to read passages. */
  const showStopped = (failure: Failure, returnTo: CorefModelChoice | null) =>
    set({ ...off, status: 'error', returnTo, ...failure });

  const run = async (gen: number, choice: CorefModelChoice) => {
    const signal = abort?.signal;
    const check = () => {
      if (gen !== generation) throw new Superseded();
    };
    const gpu = await deps.hasWebGpu();
    check();
    const load = async (entry: CorefManifestEntry) => {
      await loadIntoHost(entry, gpu, check);
      check();
    };
    const holds = (entry: CorefManifestEntry) => deps.host.isLoaded() && same(loaded, entry);

    // Start from the cache, so a session opens without the network.
    const active = readJson<CorefManifestEntry>(ACTIVE_KEY);
    const skipped = readJson<SkippedVersions>(SKIPPED_KEY) ?? {};
    let present = active && (await isEntryCached(active, deps.store)) ? active : null;
    check();
    const probe = readProbe(present);
    // The player asked again for a download that failed.
    const retried = state.work === 'first' || state.work === 'switch';
    // Without a verdict, Auto stays on the present model once the player refused the big one.
    const untried: CorefModelId | null = gpu ? (skipped.big && present ? present.model : null) : 'small';
    const autoModel: CorefModelId | null = probe ? (probe.passed ? 'big' : 'small') : untried;
    const picks = (by: CorefModelChoice, model: CorefModelId) => by === model || (by === 'auto' && autoModel === model);
    // The present model reads on while another one downloads.
    const cached = present && picks(choice, present.model) ? present : null;
    const earlier = present && (settledChoice && picks(settledChoice, present.model) ? settledChoice : present.model);
    const returnTo = cached ? null : earlier;
    const stop = async (error: unknown, entry: CorefManifestEntry | null) => {
      const failure = await failureOf(error, entry);
      check();
      showStopped(failure, returnTo);
    };
    const onDevice = present !== null;
    if (present && !holds(present)) {
      try {
        await load(present);
      } catch (error) {
        check();
        // Only the model the choice names has to open.
        if (cached) return stop(error, cached);
        present = null;
      }
    }
    let unstarted = unstartedFor(choice);
    if (unstarted && !(await isEntryCached(unstarted, deps.store))) unstarted = null;
    check();
    if (present) {
      if (cached) settledChoice = choice;
      // Nothing shows as a download until one starts, except for that Retry.
      set({ ...readyState(present), ...(!cached && { work: retried ? 'switch' : 'open', returnTo }) });
      if (cached && dropPartial) await pruneCache(cached, deps.store).catch(() => {});
      check();
    } else {
      set({ ...off, status: 'downloading', work: !retried && (unstarted || onDevice) ? 'open' : 'first', returnTo });
    }
    dropPartial = false;
    // A load or a test after a transfer still shows as the end of that download.
    let transferred = false;
    const fetchEntry = async (entry: CorefManifestEntry) => {
      const arrived = await isEntryCached(entry, deps.store);
      check();
      if (arrived) {
        if (!cached && !transferred) set({ work: 'open' });
        return;
      }
      transferred = true;
      set({ work: cached ? 'update' : present ? 'switch' : 'first' });
      workerFree = true;
      try {
        await downloadEntry(entry, deps.store, (progress) => {
          if (gen === generation) set({ progress });
        }, signal);
      } finally {
        workerFree = false;
        await reloading;
      }
      check();
      // The load and the probe follow; the row reads "Preparing…" until ready.
      set({ progress: null });
    };
    // Set when Auto finds that the present model does not work, so a failure after it does not bring it back.
    let presentBroken = false;
    /** Loads the big model when the host does not hold it, and tests its speed for Auto. */
    const testSpeed = async (big: CorefManifestEntry): Promise<SpeedTest> => {
      try {
        if (!holds(big)) await load(big);
        // The first run compiles the graphs. Both wait in line together, so no passage runs between them and counts as Big's time.
        const compiled = deps.host.resolve(PROBE_PASSAGE);
        const timed = deps.host.resolve(PROBE_PASSAGE, signal);
        timed.catch(() => {});
        await compiled;
        check();
        const start = deps.now();
        await timed;
        check();
        return deps.now() - start < PROBE_LIMIT_MS ? 'fast' : 'slow';
      } catch (error) {
        check();
        // Files the browser cleared say nothing about the model.
        const arrived = await isEntryCached(big, deps.store);
        check();
        if (!arrived) throw error;
        console.warn('Auto does not use the big Character Mentions model', error);
        if (same(present, big)) presentBroken = true;
        return 'broken';
      }
    };
    /** Auto's verdict on a big model that is on the device. A newer one that is broken leaves it to the present one. */
    const judge = async (big: CorefManifestEntry): Promise<ProbeRecord> => {
      const result = await testSpeed(big);
      if (result !== 'broken' || present?.model !== 'big' || same(present, big)) return { bigVersion: big.version, passed: result === 'fast' };
      const passed = (probe?.passed && probe.bigVersion === present.version) || (await testSpeed(present)) === 'fast';
      return { bigVersion: present.version, passed, broken: big.version };
    };

    // The model on its way in.
    let wanted: CorefManifestEntry | null = null;
    try {
      manifestCache = null;
      const list = await manifest(signal).catch((error: unknown): CorefManifest => {
        // Without a connection, the pick is among the models whose files are here.
        if (!unstarted) throw error;
        return { ...(present && { [present.model]: present }), [unstarted.model]: unstarted };
      });
      check();
      // In place of a version the player canceled: the present one, or nothing for Auto to pick.
      const offered = (entry?: CorefManifestEntry) => {
        if (!entry || !present || entry.version > (skipped[entry.model] ?? 0)) return entry;
        if (entry.model === present.model) return present;
        return choice === 'auto' ? undefined : entry;
      };
      const broken = choice === 'auto' && probe?.broken !== undefined && list.big?.version === probe.broken;
      const big = broken ? present! : offered(list.big);
      // A big version the player did not cancel needs the small one to fall back on.
      const small = offered(list.small) ?? (big && !same(present, big) ? list.small : undefined);
      const offer = { ...list, big, small };
      const { entry, probe: mustProbe } = firstPick(offer, choice, gpu, probe);
      let target = entry;
      wanted = target;
      offers = [target, ...(mustProbe ? [offer.small!] : [])].filter((each) => !same(present, each));
      let verdict: ProbeRecord | null = null;
      if (mustProbe) {
        // The probe needs the big model on the device (Q40).
        await fetchEntry(target);
        verdict = await judge(target);
        if (!verdict.passed) target = offer.small!;
        else if (verdict.broken) target = present!;
        wanted = target;
        // Only an update that changes the model waits until that model is in: a canceled one leaves Auto on the present one.
        if (!cached || cached.model === target.model) writeJson(PROBE_KEY, verdict);
      }
      if (!holds(target) || !(present && same(present, target))) {
        await fetchEntry(target);
        if (!holds(target)) await load(target);
      }
      // The new model is in, so Cancel has nothing to return to.
      set({ returnTo: null });
      if (verdict) writeJson(PROBE_KEY, verdict);
      writeJson(ACTIVE_KEY, target);
      settledChoice = choice;
      // Files that stay are the next run's to delete. The new model works.
      await pruneCache(target, deps.store).catch(() => { dropPartial = true; });
      check();
      set(readyState(target));
    } catch (error) {
      check();
      const failure = await failureOf(error, wanted);
      check();
      if (!cached && wanted && failure.failed === 'start') writeJson(UNSTARTED_KEY, wanted);
      if (!present || presentBroken) return showStopped(failure, returnTo);
      console.warn('Character Mentions kept the present model', error);
      if (!holds(present)) {
        try {
          await load(present);
        } catch (lost) {
          return stop(lost, present);
        }
      }
      // A failed update, or no network, is quiet (US52). A failed switch is the player's to try again.
      set({ ...readyState(present), ...(!cached && { returnTo, ...failure }) });
    }
  };

  /** Deletes every file. The records go only after the files, so a failed delete runs again at the next start. */
  const removeAll = async () => {
    await pruneCache(null, deps.store);
    remove(ACTIVE_KEY);
    remove(SKIPPED_KEY);
    remove(UNSTARTED_KEY);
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
      const removeFiles = !settings.enabled && (!!previous?.enabled || readJson(ACTIVE_KEY) !== null || readJson(UNSTARTED_KEY) !== null);
      queue = queue.then(async () => {
        if (gen !== generation) return;
        await unload();
        if (removeFiles) await removeAll().catch(() => {});
      });
      return;
    }
    const again = previous?.choice === settings.choice;
    if (state.returnTo !== null && !again) dropPartial = true;
    const returnTo = again ? state.returnTo : null;
    if (state.status === 'ready') {
      // eslint-disable-next-line i18next/no-literal-string -- work ids
      const retried = state.failed === 'start' ? 'open' : 'switch';
      set({ work: again && state.failed ? retried : null, returnTo, progress: null, error: null, failed: null });
    } else {
      const onDevice = readJson(ACTIVE_KEY) ?? unstartedFor(settings.choice);
      const retried = again && state.failed === 'download';
      set({ ...off, status: 'downloading', work: onDevice && !retried ? 'open' : 'first', returnTo });
    }
    queue = queue.then(() => run(gen, settings.choice)).catch((error: unknown) => {
      if (gen !== generation || error instanceof Superseded) return;
      showStopped({ error: messageOf(error), failed: 'download' }, null);
    }).finally(() => { settledGeneration = gen; });
  };

  // Every read that lost the model waits on the same reload.
  let recovering: Promise<void> | null = null;
  const recover = (lost: CorefManifestEntry): Promise<void> => {
    if (recovering) return recovering;
    const gen = generation;
    const reload = async () => {
      // A sync that ran first may have switched the model, stopped on an error, or turned the feature off.
      if (loaded !== lost || state.status === 'error' || !last?.enabled || last.blocked) return;
      try {
        await loadIntoHost(lost, await deps.hasWebGpu());
      } catch (error) {
        const failure = await failureOf(error, lost);
        // A sync that still runs loads what it needs itself, and so does one that came in between.
        if (gen !== generation || settledGeneration !== gen) return;
        showStopped(failure, state.returnTo);
      }
    };
    if (workerFree) {
      workerFree = false;
      reloading = reload();
    } else {
      queue = queue.then(reload);
    }
    recovering = (reloading ?? queue).finally(() => { recovering = reloading = null; });
    return recovering;
  };
  /** Stops on the error when the model that just came back is lost again, so no passage loads it in a loop. */
  const giveUp = (error: CorefModelLostError) => {
    // A newer sync loads what it needs itself.
    if (state.status !== 'ready' || settledGeneration !== generation) return;
    showStopped({ error: messageOf(error), failed: 'start' }, state.returnTo);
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
      if (state.returnTo !== 'auto') remove(PROBE_KEY);
    },
    async whenIdle() {
      // A run or reload can queue another, so wait until neither changes.
      for (let seen: unknown[] = []; seen[0] !== queue || seen[1] !== recovering;) {
        seen = [queue, recovering];
        await Promise.allSettled([queue, recovering]);
      }
    },
    async plannedSize(choice) {
      try {
        // A sync aborts the manifest request it started, so ask again without its signal.
        const list = await manifest().catch(() => manifest());
        return entrySize(firstPick(list, choice, await deps.hasWebGpu(), readProbe(readJson(ACTIVE_KEY))).entry);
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
        if (state.status !== 'ready') return null;
        return deps.host.resolve(text, signal).catch((again: unknown) => {
          if (!(again instanceof CorefModelLostError)) throw again;
          giveUp(again);
          return null;
        });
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
