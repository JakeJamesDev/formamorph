/**
 * Singleton client for the semantic-memory embedding worker. Same request/response contract as
 * createWorkerClient (ids, failAll on worker error) extended with download-progress events, which
 * the shared factory has no channel for — progress messages invoke the request's callback without
 * settling its promise.
 */
import { useSyncExternalStore } from 'react';
import { i18n } from '@/i18n/instance';
import { randomUUID } from '@/lib/uuid';
import type { EmbedRole } from './embedder';
import { isEmbeddingModelCached } from './embeddingModelFiles';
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

/** Who can hold the model. The semantic features of play and their settings hold it as one. */
export type EmbeddingModelUser = 'game' | 'help' | 'testBench';

/** The load in flight, and the Settings rows that show it. */
interface RunningLoad {
  rows: Set<EmbeddingModelRow>;
  done: Promise<void>;
}

let running: RunningLoad | null = null;
/** The dispose in flight. A load waits for it, so the dispose does not end the new load's worker. */
let disposing: Promise<void> | null = null;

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
      await disposing;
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
      publishEmbeddingModelState({ ...IDLE_EMBEDDING_MODEL, ready: true });
      void dropRetiredEmbeddingModel();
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
 * used, which then shows the load. A try after a failure also shows in the rows that showed the failure; a try
 * that names no row shows in none.
 */
export function loadEmbeddingModel(user: EmbeddingModelUser, row?: EmbeddingModelRow): Promise<void> {
  holders.add(user);
  if (isEmbeddingModelReady()) return Promise.resolve();
  if (!running) running = startLoad(row ? [...embeddingModelState().rows, row] : []);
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
}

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

/** Opens the model when it is loaded or all its files are in the browser cache. Never downloads; false when it can't. */
export async function openCachedEmbeddingModel(user: EmbeddingModelUser): Promise<boolean> {
  if (!isEmbeddingModelReady() && !(await isEmbeddingModelCached())) return false;
  await loadEmbeddingModel(user);
  return true;
}

/** Embed texts into L2-normalized vectors, one per input, in input order. Rejects after `boundMs` when given. */
export async function embedTexts(texts: string[], role: EmbedRole, boundMs?: number): Promise<Float32Array[]> {
  if (texts.length === 0) return [];
  const request = run({ cmd: 'embed', texts, role }) as Promise<ArrayBuffer[]>;
  const buffers = boundMs === undefined ? await request : await withTimeout(request, boundMs, null);
  if (!buffers) throw new Error(`Embedding timed out after ${boundMs} ms`);
  return buffers.map((b) => new Float32Array(b));
}

/**
 * Let go of the model. When nobody else holds it, free it (WASM memory + sessions), kill the worker and stop a
 * load in flight; in-flight requests reject.
 */
export async function disposeEmbeddingModel(user: EmbeddingModelUser): Promise<void> {
  leaveEmbeddingModelLoad(user);
  if (holders.size > 0) return;
  if (running) {
    running = null;
    publishEmbeddingModelState(IDLE_EMBEDDING_MODEL);
  }
  if (embeddingModelState().ready) loseModel();
  if (!workerInstance) return;
  disposing ??= (async () => {
    await run({ cmd: 'dispose' }).catch(() => {}); // dying anyway; terminate below is the real cleanup
    workerInstance?.terminate();
    workerInstance = null;
    pendingRequests.forEach((req) => req.reject(terminated()));
    pendingRequests.clear();
    disposing = null;
  })();
  await disposing;
}
