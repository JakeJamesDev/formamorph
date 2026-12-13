/**
 * Web Worker hosting the semantic-memory embedding model (transformers.js, WASM backend). Keeps model
 * download + inference off the main thread. Protocol matches the other workers'
 * `{ type: 'success' | 'error', id, ... }` shape, plus `{ type: 'progress', id, ... }` events streamed
 * during model download so the Settings toggle can show a real progress bar.
 */
import { env } from '@huggingface/transformers';
import ortMjsUrl from 'onnxruntime-web-dist/ort-wasm-simd-threaded.jsep.mjs?url';
import ortWasmUrl from 'onnxruntime-web-dist/ort-wasm-simd-threaded.jsep.wasm?url';
import { loadEmbedder, type Embedder, type EmbedRole } from './embedder';

// The page sends no COOP/COEP headers, so it is not cross-origin-isolated and multithreaded WASM
// (SharedArrayBuffer) is unavailable — pin to one thread rather than let the runtime probe and warn.
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
  // The bundled runtime files, as absolute URLs because the runtime's XHR rejects root-relative ones.
  env.backends.onnx.wasm.wasmPaths = {
    mjs: new URL(ortMjsUrl, import.meta.url).href,
    wasm: new URL(ortWasmUrl, import.meta.url).href,
  };
}

let embedder: Embedder | null = null;
let loading: Promise<Embedder> | null = null;

type WorkerRequest =
  | { cmd: 'load' | 'dispose'; id: string }
  | { cmd: 'embed'; id: string; texts: string[]; role: EmbedRole };

const loadOnce = (id: string): Promise<Embedder> => {
  if (!loading) {
    loading = loadEmbedder({
      device: 'wasm',
      onProgress: (info) => {
        // Per-file byte progress; the client aggregates. Other statuses (initiate/done/ready) carry no bytes.
        if (info.status === 'progress') {
          self.postMessage({ type: 'progress', id, file: info.file, loaded: info.loaded, total: info.total });
        }
      },
    }).catch((err) => {
      loading = null; // let a later load retry (e.g. offline first attempt)
      throw err;
    });
  }
  return loading;
};

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  const { id } = request;
  const fail = (error: unknown) =>
    self.postMessage({ type: 'error', id, error: { message: (error as Error).message, stack: (error as Error).stack } });

  void (async () => {
    try {
      if (request.cmd === 'load') {
        embedder = await loadOnce(id);
        self.postMessage({ type: 'success', id, result: true });
      } else if (request.cmd === 'embed') {
        if (!embedder) embedder = await loadOnce(id);
        const vectors = await embedder.embed(request.texts, request.role);
        const buffers = vectors.map((vector) => vector.buffer as ArrayBuffer);
        self.postMessage({ type: 'success', id, result: buffers }, { transfer: buffers });
      } else if (request.cmd === 'dispose') {
        if (embedder) await embedder.dispose();
        embedder = null;
        loading = null;
        self.postMessage({ type: 'success', id, result: true });
      }
    } catch (error) {
      fail(error);
    }
  })();
});
