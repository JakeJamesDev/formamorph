import { vi } from 'vitest';
import { EMBEDDING_MODEL_FILES, embeddingFileUrl } from '@/lib/embeddingModelFiles';
import { disposeEmbeddingModel } from '@/lib/embeddingWorkerClient';
import { IDLE_EMBEDDING_MODEL, publishEmbeddingModelState } from '@/lib/embeddingModelState';

interface Posted { cmd: string; id: string; texts?: string[]; role?: string }
type Listener = (event: unknown) => void;

/** The device side of the embedding client: its worker and the browser's model cache, under the test's hand. */
export interface FakeEmbeddingDevice {
  /** Every message posted to any worker, in order. */
  posted: Posted[];
  /** Every address in the browser's model cache. A finished load adds the model's files. */
  cached: string[];
  /** Answer no load by itself, even one whose files are all cached. */
  holdLoads: boolean;
  /** The browser keeps no file of a finished load, as a full disk would. */
  keepsNothing: boolean;
  /** A command the worker never answers, as a wedged worker would. */
  silentOn: string | null;
  /** The vector the worker gives a text. */
  vectorOf: (text: string) => Float32Array;
  openCache: ReturnType<typeof vi.fn>;
  workers: () => number;
  /** How many loads the worker was asked for. */
  loads: () => number;
  /** Byte progress of one file of the load in flight. */
  report: (loaded: number, total: number, file?: string) => void;
  finish: () => void;
  fail: (message: string) => void;
  /** The newest worker dies, and the model with it. */
  crash: () => void;
}

const ALL_FILES = EMBEDDING_MODEL_FILES.map(embeddingFileUrl);

/**
 * Stubs `Worker` and `caches` for the real embedding client. A load waits for the test, as a download would,
 * unless every model file is cached. Every other command is answered by itself; an embed gives `vectorOf`, zeros by default.
 */
export function stubEmbeddingDevice({ cached = false }: { cached?: boolean } = {}): FakeEmbeddingDevice {
  let workers = 0;
  let reply: ((message: object) => void) | null = null;
  let crashNewest = () => {};

  class FakeWorker {
    private listeners: Listener[] = [];
    private crashListeners: Listener[] = [];
    private alive = true;
    constructor() {
      workers++;
      crashNewest = () => this.crashListeners.forEach((listener) => listener({ message: 'worker crashed' }));
    }
    addEventListener(type: string, listener: Listener) {
      if (type === 'message') this.listeners.push(listener);
      if (type === 'error') this.crashListeners.push(listener);
    }
    private send(message: object) {
      if (this.alive) this.listeners.forEach((listener) => listener({ data: message }));
    }
    postMessage(message: Posted) {
      device.posted.push(message);
      if (message.cmd === device.silentOn) return;
      const answer = (rest: object) => this.send({ id: message.id, ...rest });
      if (message.cmd === 'load' && (device.holdLoads || !ALL_FILES.every((key) => device.cached.includes(key)))) {
        reply = answer;
        return;
      }
      const result = message.cmd === 'embed' ? (message.texts ?? []).map((text) => device.vectorOf(text).slice().buffer) : true;
      const done = () => answer({ type: 'success', result });
      // The real worker takes time to free the model, so a dispose answers later than a cache read.
      if (message.cmd === 'dispose') setTimeout(done, 0);
      else queueMicrotask(done);
    }
    terminate() { this.alive = false; }
  }

  const settle = (message: object) => {
    if (!reply) throw new Error('No load is in flight');
    reply(message);
    reply = null;
  };
  const device: FakeEmbeddingDevice = {
    posted: [],
    cached: cached ? [...ALL_FILES] : [],
    holdLoads: false,
    keepsNothing: false,
    silentOn: null,
    vectorOf: () => new Float32Array(2),
    openCache: vi.fn(async (_name: string) => ({
      match: async (key: string) => (device.cached.includes(key) ? new Response('file') : undefined),
      delete: async (key: string) => {
        const held = device.cached.includes(key);
        device.cached = device.cached.filter((other) => other !== key);
        return held;
      },
    })),
    workers: () => workers,
    loads: () => device.posted.filter(({ cmd }) => cmd === 'load').length,
    report: (loaded, total, file = 'model.onnx') => {
      if (!reply) throw new Error('No load is in flight');
      reply({ type: 'progress', file, loaded, total });
    },
    finish: () => {
      if (!device.keepsNothing) device.cached = [...new Set([...device.cached, ...ALL_FILES])];
      settle({ type: 'success', result: true });
    },
    fail: (message) => settle({ type: 'error', error: { message } }),
    crash: () => crashNewest(),
  };
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('caches', { open: device.openCache });
  return device;
}

/** Ends any load, frees the model and clears the shared state, so the next test starts from nothing. */
export async function resetEmbeddingModel() {
  await Promise.all((['game', 'recall', 'rewrite', 'help', 'testBench', 'downloads'] as const).map(disposeEmbeddingModel));
  publishEmbeddingModelState(IDLE_EMBEDDING_MODEL);
}
