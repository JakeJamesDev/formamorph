/** A Character Mentions controller over a fake model server, cache, storage and worker. The real code runs between them. */
import { vi, expect, type Mock } from 'vitest';
import { createCharacterMentions, type CharacterMentions, type CharacterMentionsDeps, type CorefHostPort, type CorefModelChoice } from '@/lib/coref/characterMentions';
import { createCorefClient } from '@/lib/coref/corefClient';
import { COREF_CACHE_NAME, sha256Hex, type CorefStoreDeps } from '@/lib/coref/corefModelStore';
import { PROBE_PASSAGE } from '@/lib/coref/probePassage';
import { createWorkerClient } from '@/lib/createWorkerClient';
import { waitSoon } from '@/test/waitSoon';

export const COREF_ORIGIN = 'https://assets.test/coref/';
const enc = (text: string) => new TextEncoder().encode(text);

/** One published version's four files, with distinct bytes per model and version. */
function filesOf(model: string, version: number) {
  const hostConfig = JSON.stringify({
    architecture: model === 'big' ? 'lingmess' : 'fcoref', top_lambda: 0.4, max_span_length: 30, max_segment_len: 512, graphContract: 1,
  });
  return {
    graph_a: enc(`${model}${version}-graph-a-${'x'.repeat(2000)}`),
    graph_b: enc(`${model}${version}-graph-b`),
    tokenizer: enc(JSON.stringify({ model: { vocab: {}, merges: [] }, added_tokens: [] })),
    hostConfig: enc(hostConfig),
  };
}

const NAMES = { graph_a: 'graph_a.onnx', graph_b: 'graph_b.onnx', tokenizer: 'tokenizer.json', hostConfig: 'host-config.json' } as const;

/** A server holding manifest versions and their files. `corrupt` serves the listed file with other bytes. */
export class FakeServer {
  files = new Map<string, Uint8Array>();
  versions: Record<string, number> = {};
  corrupt = new Set<string>();
  /** URLs whose body stops halfway until the request is aborted or `hold` forgets them. */
  hold = new Set<string>();
  requests: string[] = [];

  publish(model: 'big' | 'small', version: number) {
    for (const [key, bytes] of Object.entries(filesOf(model, version))) {
      this.files.set(`${COREF_ORIGIN}${model}/${version}/${NAMES[key as keyof typeof NAMES]}`, bytes);
    }
    this.versions[model] = version;
  }

  async manifest() {
    const models: Record<string, unknown> = {};
    for (const [model, version] of Object.entries(this.versions)) {
      const files: Record<string, unknown> = {};
      for (const [key, name] of Object.entries(NAMES)) {
        const url = `${COREF_ORIGIN}${model}/${version}/${name}`;
        const bytes = this.files.get(url)!;
        files[key] = { url, size: bytes.length, sha256: await sha256Hex(new Uint8Array(bytes)) };
      }
      models[model] = { version, architecture: model === 'big' ? 'lingmess' : 'fcoref', minHostVersion: 1, scores: {}, files };
    }
    return { format: 1, models };
  }

  fetch = async (url: string, init?: RequestInit): Promise<Response> => {
    this.requests.push(url);
    if (url === `${COREF_ORIGIN}manifest.json`) {
      const body = JSON.stringify(await this.manifest());
      init?.signal?.throwIfAborted();
      return new Response(body);
    }
    const bytes = this.files.get(url);
    if (!bytes) return new Response('missing', { status: 404 });
    const body = this.corrupt.has(url) ? bytes.map((b) => b ^ 1) : bytes;
    // Two chunks, so progress reports mid-file.
    const half = Math.floor(body.length / 2);
    const { hold } = this;
    return new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(body.slice(0, half));
        const sendRest = () => {
          if (init?.signal?.aborted) controller.error(new DOMException('Aborted', 'AbortError'));
          else if (hold.has(url)) setTimeout(sendRest, 1);
          else {
            controller.enqueue(body.slice(half));
            controller.close();
          }
        };
        setImmediate(sendRest);
      },
    }));
  };
}

/** CacheStorage with one cache, in memory. */
export class FakeCaches {
  entries = new Map<string, { bytes: ArrayBuffer; headers: Headers }>();
  async open(name: string) {
    expect(name).toBe(COREF_CACHE_NAME);
    const entries = this.entries;
    const key = (r: RequestInfo | URL) => (typeof r === 'string' ? r : r instanceof URL ? r.href : r.url);
    return {
      async match(r: RequestInfo | URL) {
        const hit = entries.get(key(r));
        return hit ? new Response(hit.bytes.slice(0), { headers: hit.headers }) : undefined;
      },
      async put(r: RequestInfo | URL, response: Response) {
        entries.set(key(r), { bytes: await response.arrayBuffer(), headers: new Headers(response.headers) });
      },
      async keys() {
        return [...entries.keys()].map((url) => ({ url }) as Request);
      },
      async delete(r: RequestInfo | URL) {
        return entries.delete(key(r));
      },
    } as unknown as Cache;
  }
  async delete() {
    const had = this.entries.size > 0;
    this.entries.clear();
    return had;
  }
  /** The cached files, by base URL. */
  urls() {
    return [...new Set([...this.entries.keys()].map((k) => k.replace(/\?fm-part=\d+$/, '')))].sort();
  }
  parts(url: string) {
    return [...this.entries.keys()].filter((k) => k.startsWith(`${url}?fm-part=`)).length;
  }
}

class MemoryStorage {
  data = new Map<string, string>();
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, v);
  removeItem = (k: string) => void this.data.delete(k);
}

type ModelName = 'big' | 'small';

/** The device's coref worker: it holds one model, and a crash ends it with no answer to the request it was on. */
class FakeCorefWorker {
  model: ModelName | null = null;
  private listeners = new Map<string, (event: unknown) => void>();
  constructor(private device: { refuses: Set<ModelName>; crashes: Set<ModelName>; onRead: (text: string) => void }) {}
  addEventListener(type: string, listener: (event: unknown) => void) { this.listeners.set(type, listener); }
  terminate() { this.listeners.clear(); }
  crash() { this.listeners.get('error')?.({ message: 'Uncaught RuntimeError: memory access out of bounds' }); }
  postMessage(request: { id: string; cmd: string; text?: string; config?: { architecture: string } }) {
    queueMicrotask(() => {
      const answer = (data: object) => this.listeners.get('message')?.({ data: { id: request.id, ...data } });
      const fail = (message: string) => answer({ type: 'error', error: { name: 'Error', message } });
      if (request.cmd === 'resolve') {
        if (!this.model) return fail('No coref model is loaded');
        if (this.device.crashes.has(this.model)) return this.crash();
        this.device.onRead(request.text!);
        return answer({ type: 'success', result: [] });
      }
      this.model = null;
      if (request.cmd === 'load') {
        const model = request.config!.architecture === 'lingmess' ? 'big' : 'small';
        if (this.device.refuses.has(model)) return fail('Out of memory');
        this.model = model;
      }
      answer({ type: 'success', result: true });
    });
  }
}

export interface CorefRig {
  server: FakeServer;
  caches: FakeCaches;
  storage: MemoryStorage;
  host: {
    load: Mock<CorefHostPort['load']>;
    resolve: Mock<CorefHostPort['resolve']>;
    dispose: Mock<CorefHostPort['dispose']>;
    isLoaded: CorefHostPort['isLoaded'];
  };
  gpu: boolean;
  /** How long one probe run takes on the faked device. */
  probeMs: number;
  /** How long one read of any other passage takes. */
  readMs: number;
  /** The models this device cannot start. */
  refuses: Set<ModelName>;
  /** The models that crash this device's worker when they read. */
  crashes: Set<ModelName>;
  /** The model the host holds. A load that fails leaves none, as the worker does. */
  held: () => ModelName | null;
  /** Crashes the worker, with the model in it. */
  crash: () => void;
}

/** The controllers rigs made since the last `forgetRigs`. */
const controllers = new Set<CharacterMentions>();

/** Waits until every rig's controller has ended its queued runs and reloads. */
export const rigsIdle = async () => {
  await Promise.all([...controllers].map((controller) => controller.whenIdle()));
};

/** Drops the controllers of an ended test, whose held downloads never end. */
export const forgetRigs = () => controllers.clear();

export function corefRig(partial: Partial<Pick<CorefRig, 'gpu' | 'probeMs' | 'readMs'>> = {}, shared?: Pick<CorefRig, 'server' | 'caches' | 'storage'>) {
  const server = shared?.server ?? new FakeServer();
  const caches = shared?.caches ?? new FakeCaches();
  const storage = shared?.storage ?? new MemoryStorage();
  let clock = 0;
  const refuses = new Set<ModelName>();
  const crashes = new Set<ModelName>();
  let worker: FakeCorefWorker | null = null;
  const client = createCorefClient(createWorkerClient(() => {
    worker = new FakeCorefWorker({ refuses, crashes, onRead: (text) => { clock += text === PROBE_PASSAGE ? r.probeMs : r.readMs; } });
    return worker as unknown as Worker;
  }));
  const r: CorefRig = {
    server, caches, storage, gpu: partial.gpu ?? true, probeMs: partial.probeMs ?? 50, readMs: partial.readMs ?? 0, refuses, crashes,
    held: () => (client.isLoaded() ? worker!.model : null),
    crash: () => worker?.crash(),
    host: {
      load: vi.fn<CorefHostPort['load']>(client.load),
      resolve: vi.fn<CorefHostPort['resolve']>(client.resolve),
      dispose: vi.fn<CorefHostPort['dispose']>(client.dispose),
      isLoaded: client.isLoaded,
    },
  };
  // Small parts, so the 2 KB graph splits across cache entries as a 370 MB one does.
  const store: CorefStoreDeps = { fetch: server.fetch, caches: caches as unknown as CacheStorage, sha256: sha256Hex, partBytes: 512 };
  const deps: CharacterMentionsDeps = {
    manifestUrl: `${COREF_ORIGIN}manifest.json`, store, host: r.host, hasWebGpu: async () => r.gpu, now: () => clock, storage,
  };
  const controller = createCharacterMentions(deps);
  controllers.add(controller);
  const settled = () => waitSoon(() => {
    const { status } = controller.getState();
    if (status !== 'ready' && status !== 'error') throw new Error(`still ${status}`);
  });
  const enable = async (choice: CorefModelChoice = 'auto') => {
    controller.sync({ enabled: true, choice, blocked: false });
    await settled();
    return controller.getState();
  };
  return { ...r, store, controller, enable, settled };
}

export const urlsOf = (model: string, version: number) => Object.values(NAMES).map((n) => `${COREF_ORIGIN}${model}/${version}/${n}`).sort();
