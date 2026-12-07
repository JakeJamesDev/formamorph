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
};

export function createWorkerClient(createWorker: () => Worker) {
  const pendingRequests = new Map<string, PendingRequest>();
  let workerInstance: Worker | null = null;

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
          pendingRequest.onProgress?.(progress);
          return;
        }
        if (type === 'success') {
          pendingRequest.resolve(result);
        } else if (type === 'error') {
          pendingRequest.reject(Object.assign(new Error(error.message), error.name ? { name: error.name } : {}));
        }
        pendingRequests.delete(id);
      });
      // A worker that fails to load (script fetch/CSP failure) or a structured-clone-in error never posts a
      // `message`, so without these every awaiter hangs forever (e.g. the save-load toast never closing).
      // `discard` also drops the instance: a worker whose script failed to load won't answer later requests
      // either, so keeping it cached would hang every *subsequent* call too — the next run() builds a fresh
      // one (and can succeed once the transient cause, e.g. an offline chunk fetch, clears). A `messageerror`
      // leaves the worker itself healthy, so that one keeps the instance.
      const failAll = (reason: string, discard = false) => {
        pendingRequests.forEach((req) => req.reject(new Error(reason)));
        pendingRequests.clear();
        if (discard) {
          workerInstance?.terminate();
          workerInstance = null;
        }
      };
      workerInstance.addEventListener('error', (event) => failAll(event.message || i18n.t(($) => $.shared.workerClient.failedToLoad), true));
      workerInstance.addEventListener('messageerror', () => failAll(i18n.t(($) => $.shared.workerClient.unreadableMessage)));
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
  ): Promise<unknown> =>
    new Promise((resolve, reject) => {
      try {
        const worker = getWorker();
        const id = randomUUID();
        pendingRequests.set(id, { resolve, reject, onProgress });
        worker.postMessage({ ...payload, id }, transfer);
      } catch (error) {
        reject(error as Error);
      }
    });

  /** Terminate the worker and reject any in-flight requests (e.g. on teardown). */
  const terminate = () => {
    if (workerInstance) {
      workerInstance.terminate();
      workerInstance = null;
      // Settle awaiters instead of leaking them: a cleared promise would otherwise hang forever.
      pendingRequests.forEach((req) => req.reject(new Error('Worker terminated before response')));
      pendingRequests.clear();
    }
  };

  return { run, terminate };
}
