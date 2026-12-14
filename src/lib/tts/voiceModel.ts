/**
 * The voice model on this device: its download, its files, and the copy that speaks. The Downloads list and the
 * Text to Speech window share one, so a download started in either shows in both and goes on when the window closes.
 */
import { i18n } from '@/i18n/instance';
import { readSizedBody } from '@/lib/sizedBody';
import {
  DEFAULT_VOICE, isVoiceModelUrl, KOKORO_MODEL_BYTES, KOKORO_MODEL_FILES, kokoroFileUrl, MODEL_CACHE_NAME, OFFICIAL_FILE_URLS, VOICE_CACHE_NAME,
} from './kokoroModelFiles';
import { hasModelFile, modelFileKeys, putModelFile } from './kokoroModelCache';
import { voiceBuffer } from './kokoroVoiceFile';

export interface SpeechAudio {
  audio: Float32Array;
  sampling_rate: number;
}

export interface SpeechOptions {
  voice: string;
  speed: number;
}

/** A started voice model. */
export interface SpeechModel {
  /** An aborted `signal` ends the voice's request. The computation itself runs to its end. */
  generate: (text: string, options: SpeechOptions & { signal: AbortSignal }) => Promise<SpeechAudio>;
  dispose: () => Promise<void>;
}

/** How to start the model from the cache. The window passes it, so the speech code loads with the window. */
export interface SpeechEngine {
  load: () => Promise<SpeechModel>;
  /** Starts the official model that an earlier build cached. */
  loadOfficial: () => Promise<SpeechModel>;
}

export interface VoiceModelState {
  download: 'idle' | 'running' | 'failed';
  /** Null while no download runs, and until a running one has counted what is already here. */
  progress: { loaded: number; total: number } | null;
  /** Why the last download failed. */
  error: string | null;
  /** Whether every file of the present model is on the device. */
  complete: boolean;
  /** Bytes of the model, its voices and the older official files on the device. */
  storedBytes: number;
  /** Whether files of an earlier model are on the device. */
  earlierFiles: boolean;
  /** Whether this device can run the model. Null until checked. */
  supported: boolean | null;
  /** Whether a model is loaded and can speak. */
  loaded: boolean;
}

/** The browser APIs the model uses; tests pass fakes. */
export interface VoiceModelDeps {
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  caches: Pick<CacheStorage, 'open'>;
  hasWebGpu: () => Promise<boolean>;
  /** Bytes per cache part; tests shrink it. */
  partBytes?: number;
}

export interface VoiceModel {
  getState: () => VoiceModelState;
  subscribe: (listener: () => void) => () => void;
  /** Finds out whether this device can run the model. */
  checkSupport: () => Promise<void>;
  /** Reads again what is on the device, and whether the device can run it. */
  refresh: () => Promise<void>;
  /** Downloads the files this device lacks, and the default voice. Does nothing while a download runs. */
  download: () => void;
  /** Stops the running download and removes the present model's files. */
  cancel: () => void;
  /**
   * Starts the model, after a download when files are missing. Resolves without a loaded model after a cancel, a
   * delete or a failed download, and rejects when the model itself does not start. An aborted `signal` leaves the
   * download running and starts nothing.
   */
  start: (engine: SpeechEngine, signal: AbortSignal) => Promise<void>;
  /** Speaks `text`. Null when no model is loaded, or when it was freed before the audio was ready. */
  generate: (text: string, options: SpeechOptions) => Promise<SpeechAudio | null>;
  /** Frees the loaded model and drops a generation in progress. */
  unload: () => Promise<void>;
  /** Removes the model, the voices and the older official files, after it stopped everything that uses them. */
  deleteFiles: () => Promise<void>;
}

/** How a download ended. `official` is a failure that the cached official model can make up for. */
type DownloadEnd = 'complete' | 'stopped' | 'failed' | 'official';

interface Run {
  abort: AbortController;
  /** The window that waits to start the model, until it aborts. */
  starter: AbortSignal | null;
  /** The downloads list asked for it, so a failure always shows. */
  listed: boolean;
  error: string | null;
  end: Promise<DownloadEnd>;
}

// The share of the total a download advances between two progress reports. The network gives thousands of chunks.
const PROGRESS_STEP = 0.005;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function createVoiceModel(deps: VoiceModelDeps): VoiceModel {
  const listeners = new Set<() => void>();
  let state: VoiceModelState = {
    download: 'idle', progress: null, error: null, complete: false, storedBytes: 0, earlierFiles: false, supported: null, loaded: false,
  };
  const set = (next: Partial<VoiceModelState>) => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  };

  let run: Run | null = null;
  // Ends when no cancel or delete removes files any more. A download and a start wait for it.
  let clearing: Promise<void> = Promise.resolve();
  // The last one belongs to the open game. A game the player left can still wait for the download to end.
  let starts: { dropped: boolean; signal: AbortSignal; end: Promise<void> }[] = [];
  let defaultVoice: { abort: AbortController; end: Promise<void> } | null = null;
  let speaker: { model: SpeechModel; freed: Promise<void> | null } | null = null;
  const generations = new Set<{ drop: () => void; end: Promise<void> }>();
  let reads = 0;

  const hasAll = async <T>(files: readonly T[], has: (cache: Cache, file: T) => Promise<boolean>) => {
    try {
      const cache = await deps.caches.open(MODEL_CACHE_NAME);
      return (await Promise.all(files.map((file) => has(cache, file)))).every(Boolean);
    } catch {
      return false;
    }
  };
  const isComplete = () => hasAll(KOKORO_MODEL_FILES, (cache, file) => hasModelFile(cache, file, deps.partBytes));
  const hasOfficial = () => hasAll(OFFICIAL_FILE_URLS, async (cache, url) => (await cache.match(url)) !== undefined);

  /** The voice model's keys in both caches. */
  async function ownKeys() {
    const [models, voices] = await Promise.all([deps.caches.open(MODEL_CACHE_NAME), deps.caches.open(VOICE_CACHE_NAME)]);
    return [
      ...(await models.keys()).filter(({ url }) => isVoiceModelUrl(url)).map(({ url }) => ({ cache: models, url })),
      ...(await voices.keys()).map(({ url }) => ({ cache: voices, url })),
    ];
  }

  async function sizeOf(cache: Cache, url: string): Promise<number> {
    const pinned = KOKORO_MODEL_FILES.find(({ path }) => kokoroFileUrl(path) === url);
    if (pinned) return pinned.size;
    const hit = await cache.match(url);
    if (!hit) return 0;
    // A file the speech library stored keeps the server's headers, which can lack a length.
    return Number(hit.headers.get('content-length')) || (await hit.blob()).size;
  }

  async function readDevice(): Promise<Pick<VoiceModelState, 'complete' | 'storedBytes' | 'earlierFiles'>> {
    const [complete, files] = await Promise.all([
      isComplete(),
      ownKeys().then((keys) => Promise.all(keys.map(async ({ cache, url }) => ({ url, size: await sizeOf(cache, url) })))).catch(() => []),
    ]);
    return {
      complete,
      storedBytes: files.reduce((sum, { size }) => sum + size, 0),
      earlierFiles: files.some(({ url }) => OFFICIAL_FILE_URLS.includes(url)),
    };
  }

  async function checkSupport() {
    set({ supported: await deps.hasWebGpu() });
  }

  async function readStored() {
    const turn = ++reads;
    const device = await readDevice();
    if (turn === reads) set(device);
  }

  async function fetchFiles(signal: AbortSignal): Promise<void> {
    const cache = await deps.caches.open(MODEL_CACHE_NAME);
    const total = KOKORO_MODEL_BYTES;
    const missing: (typeof KOKORO_MODEL_FILES)[number][] = [];
    let done = 0;
    for (const file of KOKORO_MODEL_FILES) {
      if (await hasModelFile(cache, file, deps.partBytes)) done += file.size;
      else missing.push(file);
    }
    let reported = -Infinity;
    const report = (loaded: number) => {
      if (signal.aborted || (loaded < total && loaded - reported < total * PROGRESS_STEP)) return;
      reported = loaded;
      set({ progress: { loaded, total } });
    };
    report(done);
    for (const file of missing) {
      const { path, size } = file;
      const response = await deps.fetch(kokoroFileUrl(path), { signal, cache: 'no-store' });
      if (!response.ok) throw new Error(i18n.t(($) => $.game.characterMentions.downloadFailed, { status: response.status }));
      const bytes = await readSizedBody(response, size, (loaded) => report(done + loaded));
      if (!bytes) throw new Error(i18n.t(($) => $.game.tts.fileIncomplete));
      signal.throwIfAborted();
      await putModelFile(cache, file, bytes, deps.partBytes);
      done += size;
      if (done < total) void readStored();
    }
  }

  /** Gets the default voice beside the model, so the first reading needs no network. The download never waits for it. */
  function fetchDefaultVoice(): void {
    if (defaultVoice) return;
    const abort = new AbortController();
    const end = voiceBuffer(DEFAULT_VOICE, deps, abort.signal)
      .then(() => {}, (error: unknown) => {
        if (!abort.signal.aborted) console.warn('The default voice did not arrive', error);
      })
      .then(() => {
        defaultVoice = null;
        return abort.signal.aborted ? undefined : readStored();
      });
    defaultVoice = { abort, end };
  }

  async function transfer(current: Run, cleared: Promise<void>): Promise<DownloadEnd> {
    const { signal } = current.abort;
    let end: DownloadEnd = 'complete';
    await cleared;
    if (signal.aborted) return 'stopped';
    fetchDefaultVoice();
    try {
      await fetchFiles(signal);
    } catch (error) {
      current.error = messageOf(error);
      end = !signal.aborted && current.starter?.aborted === false && await hasOfficial() ? 'official' : 'failed';
    }
    reads++; // Discards a read that began before the last file was stored.
    const device = await readDevice();
    // A cancel or a delete has already set the state.
    if (signal.aborted) return 'stopped';
    run = null;
    set({ ...device, progress: null, ...(end === 'failed' || (end === 'official' && current.listed) ? { download: 'failed', error: current.error } : { download: 'idle', error: null }) });
    return end;
  }

  function begin(): Run {
    if (run) return run;
    const current: Run = { abort: new AbortController(), starter: null, listed: false, error: null, end: Promise.resolve('stopped') };
    run = current;
    set({ download: 'running', progress: null, error: null });
    current.end = transfer(current, clearing);
    return current;
  }

  /** Ends the running download now. Resolves when it can write no file any more. */
  async function stop(): Promise<void> {
    const ends = [run?.end, defaultVoice?.end];
    defaultVoice?.abort.abort();
    if (run) {
      run.abort.abort();
      run = null;
      set({ download: 'idle', progress: null, error: null });
    }
    await Promise.all(ends);
  }

  /** Runs `work` after every earlier removal, and holds back downloads and starts until it ends. */
  function clear(work: () => Promise<void>): Promise<void> {
    const cleared = clearing.then(work);
    clearing = cleared.catch(() => {});
    return cleared;
  }

  function unload(): Promise<void> {
    const current = speaker;
    if (!current) return Promise.resolve();
    current.freed ??= (async () => {
      const running = [...generations];
      running.forEach(({ drop }) => drop());
      // The model must not go while it still computes.
      await Promise.all(running.map(({ end }) => end));
      try {
        await current.model.dispose();
      } catch (error) {
        console.error('Failed to unload TTS model:', error);
      } finally {
        speaker = null;
        set({ loaded: false });
      }
    })();
    return current.freed;
  }

  async function runStart(mine: { dropped: boolean; signal: AbortSignal }, engine: SpeechEngine, cleared: Promise<void>): Promise<void> {
    const left = () => mine.dropped || mine.signal.aborted;
    await cleared;
    let failed: Run | null = null;
    if (!(await isComplete())) {
      if (left()) return;
      const current = begin();
      current.starter = mine.signal;
      const end = await current.end;
      if (end === 'stopped' || end === 'failed') return;
      if (end === 'official') failed = current;
    }
    let model: SpeechModel | null = null;
    try {
      if (!left()) model = await (failed ? engine.loadOfficial() : engine.load());
    } catch (error) {
      if (!failed && !left()) throw error;
    }
    if (model && left()) await model.dispose().catch(() => {});
    else if (model) {
      speaker = { model, freed: null };
      set({ loaded: true });
      // The first start removes the older official files.
      void readStored();
    } else if (failed && failed.starter === mine.signal && !mine.dropped && !run && !state.complete) {
      // Only the last game that waited reports the failure. An earlier one cannot know whether the official model starts.
      set({ download: 'failed', error: failed.error });
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    checkSupport,
    async refresh() {
      await Promise.all([readStored(), checkSupport()]);
    },
    download() { begin().listed = true; },
    cancel() {
      if (!run) return;
      const stopped = stop();
      clear(async () => {
        await stopped;
        const cache = await deps.caches.open(MODEL_CACHE_NAME);
        await Promise.all(KOKORO_MODEL_FILES.flatMap((file) => modelFileKeys(file, deps.partBytes)).map((key) => cache.delete(key)));
      }).catch((error: unknown) => console.warn('Unable to remove the voice model files', error)).finally(readStored);
    },
    async start(engine, signal) {
      const last = starts.at(-1);
      if (last && !last.signal.aborted) return last.end;
      if (speaker && !speaker.freed) return;
      const mine = { dropped: false, signal, end: Promise.resolve() };
      starts.push(mine);
      mine.end = runStart(mine, engine, Promise.all([clearing, speaker?.freed]).then(() => {}));
      try {
        await mine.end;
      } finally {
        starts = starts.filter((entry) => entry !== mine);
      }
    },
    generate(text, options) {
      const current = speaker;
      if (!current || current.freed) return Promise.resolve(null);
      return new Promise((resolve, reject) => {
        const abort = new AbortController();
        const work = current.model.generate(text, { ...options, signal: abort.signal });
        const drop = () => {
          resolve(null);
          abort.abort();
        };
        const generation = { drop, end: work.then(() => {}, () => {}) };
        generations.add(generation);
        work.then(resolve, reject).finally(() => generations.delete(generation));
      });
    },
    unload,
    async deleteFiles() {
      const stopped = stop();
      const started = starts.map((start) => {
        start.dropped = true;
        return start.end.catch(() => {});
      });
      const freed = unload();
      set({ download: 'idle', error: null });
      try {
        await clear(async () => {
          await Promise.all([stopped, freed, ...started]);
          await Promise.all((await ownKeys()).map(({ cache, url }) => cache.delete(url)));
        });
      } finally {
        await readStored();
      }
    },
  };
}
