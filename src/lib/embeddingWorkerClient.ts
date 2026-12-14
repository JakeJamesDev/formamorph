/**
 * Singleton client for the embedding worker. Same request/response contract as
 * createWorkerClient (ids, failAll on worker error) extended with download-progress events, which
 * the shared factory has no channel for — progress messages invoke the request's callback without
 * settling its promise.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { i18n } from '@/i18n/instance';
import { randomUUID } from '@/lib/uuid';
import type { EmbedRole } from './embedder';
import { deleteStoredFiles, isEmbeddingModelCached } from './embeddingModelFiles';
import {
  embeddingModelState, IDLE_EMBEDDING_MODEL, publishEmbeddingModelState, subscribeEmbeddingModelState,
  type EmbeddingLoadProgress, type EmbeddingModelRow, type EmbeddingModelState,
} from './embeddingModelState';
import { dropRetiredEmbeddingModel } from './retiredEmbeddingModel';
import { withTimeout } from './withTimeout';

type ProgressCallback = (progress: EmbeddingLoadProgress) => void;

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  onProgress?: ProgressCallback;
  /** Per-file byte counts so multi-file downloads sum instead of flickering between files. */
  files?: Map<string, { loaded: number; total: number }>;
}

interface WorkerReply {
  type: 'success' | 'error' | 'progress';
  id: string;
  result?: unknown;
  error?: { message: string };
  file?: string;
  loaded?: number;
  total?: number;
}

const pendingRequests = new Map<string, PendingRequest>();
let workerInstance: Worker | null = null;
/** Who waits for the model or uses it. It is freed when the last one lets go. */
const holders = new Set<EmbeddingModelUser>();
/** Who asked for a model that has not come. A failed load keeps them, so a later try still answers them. */
const unanswered = new Set<EmbeddingModelUser>();

const getWorker = (): Worker => {
  if (!workerInstance) {
    workerInstance = new Worker(new URL('./embeddingWorker.ts', import.meta.url), { type: 'module' });
    workerInstance.addEventListener('message', (event: MessageEvent<WorkerReply>) => {
      const { type, id, result, error, file, loaded, total } = event.data;
      const pending = pendingRequests.get(id);
      if (!pending) return;
      if (type === 'progress') {
        if (pending.onProgress && file !== undefined) {
          const files = (pending.files ??= new Map());
          files.set(file, { loaded: loaded ?? 0, total: total ?? 0 });
          let sumLoaded = 0, sumTotal = 0;
          files.forEach((f) => { sumLoaded += f.loaded; sumTotal += f.total; });
          pending.onProgress({ loaded: sumLoaded, total: sumTotal });
        }
        return; // progress never settles the promise
      }
      if (type === 'success') pending.resolve(result);
      else pending.reject(new Error(error?.message || i18n.t(($) => $.game.embeddingWorkerClient.workerError)));
      pendingRequests.delete(id);
    });
    const failAll = (reason: string, discard = false) => {
      pendingRequests.forEach((req) => req.reject(new Error(reason)));
      pendingRequests.clear();
      if (discard) {
        workerInstance?.terminate();
        workerInstance = null;
        if (embeddingModelState().ready) loseModel();
      }
    };
    workerInstance.addEventListener('error', (event) => failAll(event.message || i18n.t(($) => $.game.embeddingWorkerClient.workerFailedToLoad), true));
    workerInstance.addEventListener('messageerror', () => failAll(i18n.t(($) => $.game.embeddingWorkerClient.messageUnreadable)));
  }
  return workerInstance;
};

const run = (payload: Record<string, unknown>, onProgress?: ProgressCallback): Promise<unknown> =>
  new Promise((resolve, reject) => {
    try {
      const worker = getWorker();
      const id = randomUUID();
      pendingRequests.set(id, { resolve, reject, onProgress });
      worker.postMessage({ ...payload, id });
    } catch (error) {
      reject(error as Error);
    }
  });

/** Who can hold the model. The semantic features of play and their settings hold it as one. The recall Tool and the
 *  rewrite of a character's description hold it apart from them, because those two never download it. The Downloads
 *  list holds it only until its own download ends. */
export type EmbeddingModelUser = 'game' | 'recall' | 'rewrite' | 'help' | 'testBench' | 'downloads';

/** The load in flight, and the Settings rows that show it. */
interface RunningLoad {
  rows: Set<EmbeddingModelRow>;
  done: Promise<void>;
}

let running: RunningLoad | null = null;
const DISPOSE_BOUND_MS = 2000;
/** The end of a worker and the removal of files in flight. A load waits for it, so the new load keeps its worker and
 *  finds none of the files that go. Never rejects. */
let closing: Promise<void> | null = null;

/** Runs `step` after the closing in flight, as a part of it. */
function close(step: () => Promise<void>): Promise<void> {
  const done = (closing ?? Promise.resolve()).then(step);
  const settled = done.catch(() => {}).then(() => { if (closing === settled) closing = null; });
  closing = settled;
  return done;
}

/** A loaded model is gone, and nobody holds it. */
function loseModel() {
  holders.clear();
  publishEmbeddingModelState({ ...embeddingModelState(), ready: false });
}

const terminated = () => new Error(i18n.t(($) => $.game.embeddingWorkerClient.terminated));

function startLoad(rows: Iterable<EmbeddingModelRow>): RunningLoad {
  const load: RunningLoad = { rows: new Set(rows), done: Promise.resolve() };
  const stopped = () => running !== load;
  const publish = (state: Partial<EmbeddingModelState>) => publishEmbeddingModelState({ ...IDLE_EMBEDDING_MODEL, rows: [...load.rows], ...state });
  load.done = (async () => {
    try {
      await closing;
      const downloading = !(await isEmbeddingModelCached());
      if (stopped()) throw terminated();
      publish({ downloading });
      let shown = '';
      await run({ cmd: 'load' }, (progress) => {
        if (!downloading || stopped()) return;
        // The worker reports every chunk, and each publish renders its readers, so one per percent goes out.
        const step = `${Math.floor((progress.loaded / progress.total) * 100)}/${progress.total}`;
        if (step === shown) return;
        shown = step;
        publish({ downloading, progress });
      });
      if (stopped()) throw terminated();
      unanswered.clear();
      publishEmbeddingModelState({ ...IDLE_EMBEDDING_MODEL, ready: true });
      void dropRetiredEmbeddingModel().then(filesChanged);
    } catch (failure) {
      if (!stopped()) {
        holders.clear();
        publish({ error: failure instanceof Error ? failure.message : String(failure) });
      }
      throw failure;
    } finally {
      if (!stopped()) running = null;
    }
  })();
  return load;
}

/**
 * Download (or re-open from the browser cache) the embedding model, or join the load in flight. Resolves when
 * inference-ready. `embeddingModelState` holds the progress and the error. `row` is the Settings row the player
 * used, which then shows the load. A try after a failure also shows in the rows that showed the failure. Only the
 * game's own start, which names no row, shows in none.
 */
export function loadEmbeddingModel(user: EmbeddingModelUser, row?: EmbeddingModelRow): Promise<void> {
  holders.add(user);
  if (isEmbeddingModelReady()) return Promise.resolve();
  unanswered.add(user);
  // eslint-disable-next-line i18next/no-literal-string -- a user id
  if (!running) running = startLoad(row ? [...embeddingModelState().rows, row] : user === 'game' ? [] : embeddingModelState().rows);
  else if (row && !running.rows.has(row)) {
    running.rows.add(row);
    showRows([...running.rows]);
  }
  return running.done;
}

/** Changes the rows alone. A load that has not published yet publishes them itself. */
function showRows(rows: readonly EmbeddingModelRow[]) {
  const state = embeddingModelState();
  if (state.downloading || !running) publishEmbeddingModelState({ ...state, rows });
}

/** This row's setting went off, so it shows the load or its error no more. The load goes on. */
export function leaveEmbeddingModelRow(row: EmbeddingModelRow): void {
  running?.rows.delete(row);
  const { rows } = embeddingModelState();
  if (rows.includes(row)) showRows(rows.filter((other) => other !== row));
}

/** This user waits for the model or uses it no more. A load in flight goes on, and a loaded model stays. */
export function leaveEmbeddingModelLoad(user: EmbeddingModelUser): void {
  holders.delete(user);
  unanswered.delete(user);
}

/** Whether this user asked for a model that has not come: its load runs, or failed and can be tried again. */
export const waitsForEmbeddingModel = (user: EmbeddingModelUser): boolean => unanswered.has(user);

/** Whether the load in flight is for this user too. */
export const isEmbeddingModelLoadingFor = (user: EmbeddingModelUser): boolean => running !== null && holders.has(user);

/** True once loadEmbeddingModel has resolved this session — the cheap guard callers check before
 *  routing scoring work here. Never triggers a download itself. */
export function isEmbeddingModelReady(): boolean {
  return embeddingModelState().ready && workerInstance !== null;
}

/** `isEmbeddingModelReady` for a component: it renders again when a load ends, whoever started it. Progress
 *  does not render it. */
export function useEmbeddingModelReady(): boolean {
  return useSyncExternalStore(subscribeEmbeddingModelState, isEmbeddingModelReady);
}

/** Holds the model for `user` while `wanted`, from the moment it is loaded, whoever loaded it. Never loads it and
 *  never lets go of it. */
export function useHoldLoadedModel(user: EmbeddingModelUser, wanted: boolean): void {
  useEffect(() => {
    if (!wanted) return;
    // Inside the publish, because the one who loaded it can let go right after.
    const hold = () => { if (isEmbeddingModelReady()) holders.add(user); };
    hold();
    return subscribeEmbeddingModelState(hold);
  }, [user, wanted]);
}

/** Opens the model when it is loaded or all its files are in the browser cache. Never downloads; false when it can't,
 *  or when `signal` ends the wait for the cache. */
export async function openCachedEmbeddingModel(user: EmbeddingModelUser, signal?: AbortSignal): Promise<boolean> {
  while (!isEmbeddingModelReady()) {
    if (closing) await closing;
    if (!(await isEmbeddingModelCached())) return false;
    if (signal?.aborted) return false;
    // Files that go now would turn the open into a download.
    if (!closing) break;
  }
  if (signal?.aborted) return false;
  await loadEmbeddingModel(user);
  return true;
}

/** `disposeEmbeddingModel` for a user that may hold nothing: a download that goes on without a holder then stays. */
export async function releaseEmbeddingModel(user: EmbeddingModelUser): Promise<void> {
  if (holders.has(user)) await disposeEmbeddingModel(user);
}

/** Embed texts into L2-normalized vectors, one per input, in input order. Rejects after `boundMs` when given, and
 *  when the model is not loaded: the worker would download it for the texts. */
export async function embedTexts(texts: string[], role: EmbedRole, boundMs?: number): Promise<Float32Array[]> {
  if (texts.length === 0) return [];
  if (!isEmbeddingModelReady()) throw terminated();
  const request = run({ cmd: 'embed', texts, role }) as Promise<ArrayBuffer[]>;
  const buffers = boundMs === undefined ? await request : await withTimeout(request, boundMs, null);
  if (!buffers) throw new Error(`Embedding timed out after ${boundMs} ms`);
  return buffers.map((b) => new Float32Array(b));
}

/** Ends the load in flight, and frees a loaded model (WASM memory + sessions) with its worker. In-flight requests reject. */
async function endModel(): Promise<void> {
  if (running) {
    running = null;
    publishEmbeddingModelState(IDLE_EMBEDDING_MODEL);
  }
  if (embeddingModelState().ready) loseModel();
  if (!workerInstance) return;
  await close(async () => {
    if (!workerInstance) return;
    // Bounded, because a busy worker answers late and the next load waits for this. Terminate is the real cleanup.
    await withTimeout(run({ cmd: 'dispose' }), DISPOSE_BOUND_MS, null).catch(() => {});
    workerInstance?.terminate();
    workerInstance = null;
    pendingRequests.forEach((req) => req.reject(terminated()));
    pendingRequests.clear();
  });
}

/** Let go of the model. When nobody else holds it, the model and a load in flight end. */
export async function disposeEmbeddingModel(user: EmbeddingModelUser): Promise<void> {
  leaveEmbeddingModelLoad(user);
  if (holders.size === 0) await endModel();
}

/** Tells the readers of the state that files went from the device, which the state does not hold. */
function filesChanged(changed: boolean) {
  if (changed) publishEmbeddingModelState({ ...embeddingModelState() });
}

/** Ends the model or its load for every user, then removes these files. Rejects when they could not go. A load that
 *  starts meanwhile waits, and downloads them again. */
export async function deleteEmbeddingModelFiles(urls: readonly string[]): Promise<void> {
  holders.clear();
  unanswered.clear();
  void endModel();
  publishEmbeddingModelState(IDLE_EMBEDDING_MODEL);
  try {
    await close(async () => { await deleteStoredFiles(urls); });
  } finally {
    filesChanged(true);
  }
}

/** Downloads the files of a loaded model that the browser did not keep. Every user of the model waits for it. */
export async function reloadEmbeddingModel(user: EmbeddingModelUser): Promise<void> {
  if (isEmbeddingModelReady()) {
    const users = [...holders];
    void endModel();
    users.forEach((held) => { holders.add(held); unanswered.add(held); });
  }
  await loadEmbeddingModel(user);
}
