/**
 * Shared request/response client for our web workers. Lazily spins up a single worker, tags each
 * request with a unique id, and resolves/rejects the matching promise when the worker replies with
 * `{ type: 'success' | 'error', id, result?, error? }`.
 *
 * Pass a factory that constructs the worker — kept as a literal
 * `new Worker(new URL('./x.ts', import.meta.url))` at the call site so Vite can statically bundle it.
 */
import { randomUUID } from "@/lib/uuid";
import { i18n } from '@/i18n/instance';
type PendingRequest = {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  onProgress?: (progress: unknown) => void;
  /** The heartbeat: silence this long from the worker about this request stops the worker. */
  timeoutMs?: number;
  timer?: ReturnType<typeof setTimeout>;
  lastProgress?: unknown;
};

export interface RunOptions {
  /** Reject with a {@link WorkerTimeoutError} after this long with no message for the request. Each progress
   *  message restarts the wait. */
  timeoutMs?: number;
}

/** A request that went silent past its timeout. The worker was terminated, so every other request failed too. */
export class WorkerTimeoutError extends Error {
  override name = 'WorkerTimeoutError';
  /** The last progress value the worker posted for this request, undefined when it posted none. */
  readonly lastProgress: unknown;
  constructor(lastProgress: unknown) {
    // eslint-disable-next-line i18next/no-literal-string -- developer error, never shown
    super('Worker timed out');
    this.lastProgress = lastProgress;
  }
}

/** The worker died or never started: its `error` event fired, or constructing it threw. Every pending request fails with it. */
export class WorkerFailedError extends Error {
  override name = 'WorkerFailedError';
}

/** A message from the worker could not be read (its `messageerror` fired). Every pending request fails with it. */
export class WorkerMessageError extends Error {
  override name = 'WorkerMessageError';
}

export interface WorkerClientOptions {
  /** Stop the worker on a `messageerror` too, for a worker whose lost message can leave it waiting for good. */
  dropOnMessageError?: boolean;
}

export function createWorkerClient(createWorker: () => Worker, { dropOnMessageError = false }: WorkerClientOptions = {}) {
  const pendingRequests = new Map<string, PendingRequest>();
  let workerInstance: Worker | null = null;

  const settle = (id: string): PendingRequest | undefined => {
    const request = pendingRequests.get(id);
    if (request) { clearTimeout(request.timer); pendingRequests.delete(id); }
    return request;
  };

  /** Reject every pending request and forget the worker, terminating it when `drop` is set. */
  const failAll = (reasonFor: (request: PendingRequest) => Error, drop: boolean) => {
    const requests = [...pendingRequests.values()];
    pendingRequests.clear();
    if (drop) {
      workerInstance?.terminate();
      workerInstance = null;
    }
    requests.forEach((request) => { clearTimeout(request.timer); request.reject(reasonFor(request)); });
  };

  const armTimer = (request: PendingRequest) => {
    if (request.timeoutMs === undefined) return;
    clearTimeout(request.timer);
    request.timer = setTimeout(() => failAll((each) => new WorkerTimeoutError(each.lastProgress), true), request.timeoutMs);
  };

  const getWorker = (): Worker => {
    if (!workerInstance) {
      workerInstance = createWorker();
      workerInstance.addEventListener('message', (event) => {
        const { type, id, result, error, progress } = event.data;
        const pendingRequest = pendingRequests.get(id);
        if (!pendingRequest) {
          console.warn(`Received response for unknown request ID: ${id}`);
          return;
        }
        if (type === 'progress') {
          pendingRequest.lastProgress = progress;
          armTimer(pendingRequest);
          pendingRequest.onProgress?.(progress);
          return;
        }
        if (type === 'success') {
          settle(id)?.resolve(result);
        } else if (type === 'error') {
          settle(id)?.reject(Object.assign(new Error(error.message), error.name ? { name: error.name } : {}));
        }
      });
      // A worker that fails to load (script fetch/CSP failure) or a structured-clone-in error never posts a
      // `message`, so without these every awaiter hangs forever (e.g. the save-load toast never closing).
      // An `error` also drops the instance: a worker whose script failed to load won't answer later requests
      // either, so keeping it cached would hang every *subsequent* call too — the next run() builds a fresh
      // one (and can succeed once the transient cause, e.g. an offline chunk fetch, clears). A `messageerror`
      // leaves the worker itself healthy, so that one keeps the instance unless `dropOnMessageError` is set.
      workerInstance.addEventListener('error', (event) => {
        const reason = event.message || i18n.t(($) => $.shared.workerClient.failedToLoad);
        failAll(() => new WorkerFailedError(reason), true);
      });
      workerInstance.addEventListener('messageerror', () => {
        const reason = i18n.t(($) => $.shared.workerClient.unreadableMessage);
        failAll(() => new WorkerMessageError(reason), dropOnMessageError);
      });
    }
    return workerInstance;
  };

  /** Send `payload` (plus a generated `id`) to the worker; resolves with its `result`. `onProgress` receives
   *  each `{ type: 'progress' }` message the worker posts for this request. `transfer` moves buffers instead
   *  of copying them. */
  const run = (
    payload: Record<string, unknown>,
    onProgress?: (progress: unknown) => void,
    transfer: Transferable[] = [],
    { timeoutMs }: RunOptions = {},
  ): Promise<unknown> =>
    new Promise((resolve, reject) => {
      const id = randomUUID();
      let worker: Worker;
      try {
        worker = getWorker();
      } catch (error) {
        reject(new WorkerFailedError(error instanceof Error ? error.message : String(error)));
        return;
      }
      try {
        const request: PendingRequest = { resolve, reject, onProgress, timeoutMs };
        pendingRequests.set(id, request);
        worker.postMessage({ ...payload, id }, transfer);
        armTimer(request);
      } catch (error) {
        settle(id);
        reject(error as Error);
      }
    });

  /** Post `payload` with no reply awaited, such as an answer to a request the worker is waiting on. */
  const send = (payload: Record<string, unknown>) => { getWorker().postMessage(payload); };

  /** Terminate the worker and reject any in-flight requests (e.g. on teardown). */
  const terminate = () => {
    if (workerInstance) {
      workerInstance.terminate();
      workerInstance = null;
      // Settle awaiters instead of leaking them: a cleared promise would otherwise hang forever.
      failAll(() => new Error('Worker terminated before response'), false);
    }
  };

  /** Whether the worker of the last request still lives. An `error` or a timeout stops it, and what it held is gone. */
  const isRunning = () => workerInstance !== null;

  return { run, send, terminate, isRunning };
}
