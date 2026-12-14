/**
 * A fake model host and browser caches for the voice model. A test that uses them mocks `kokoroModelPin.json` with
 * `voicePin`, so the upload is small; every address still comes from the real code.
 */
import { kokoroFileUrl, MODEL_CACHE_NAME } from '@/lib/tts/kokoroModelFiles';
import voicePin from './voicePin';

export const CONFIG = kokoroFileUrl('config.json');
export const WEIGHTS = kokoroFileUrl('onnx/model.onnx');
export const VOICE_BYTES = 100;

const sizeOf = (url: string) => voicePin.files.find(({ path }) => url === kokoroFileUrl(path))?.size ?? VOICE_BYTES;

export class FakeCaches {
  stores = new Map<string, Map<string, { bytes: ArrayBuffer; headers: Headers }>>();
  /** Set to make every removal fail. */
  locked = false;
  /** The largest entry the browser takes. A private window in Chromium refuses a larger one. */
  largest = Infinity;
  private store(name: string) {
    const store = this.stores.get(name) ?? new Map<string, { bytes: ArrayBuffer; headers: Headers }>();
    this.stores.set(name, store);
    return store;
  }
  urls = (name = MODEL_CACHE_NAME) => [...this.store(name).keys()];
  seed(name: string, urls: readonly string[], size: number) {
    for (const url of urls) this.store(name).set(url, { bytes: new ArrayBuffer(size), headers: new Headers() });
  }
  open = async (name: string) => ({
    match: async (url: string) => {
      const hit = this.store(name).get(url);
      return hit && new Response(hit.bytes.slice(0), { headers: hit.headers });
    },
    put: async (url: string, response: Response) => {
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength > this.largest) throw new Error('Unexpected internal error.');
      this.store(name).set(url, { bytes, headers: new Headers(response.headers) });
    },
    keys: async () => [...this.store(name).keys()].map((url) => ({ url })),
    delete: async (url: string) => {
      if (this.locked) throw new Error('The cache is busy');
      return this.store(name).delete(url);
    },
  }) as unknown as Cache;
}

/** The model host. It answers in two chunks, so a transfer can stop between them. */
export class FakeHub {
  requests: string[] = [];
  offline = false;
  /** Addresses that stop halfway until the request aborts or `hold` forgets them. */
  hold = new Set<string>();
  /** Addresses whose body ends one byte early. */
  short = new Set<string>();
  /** Addresses whose connection breaks halfway. */
  drop = new Set<string>();
  refuse = new Map<string, number>();
  aborted: string[] = [];
  fetch = async (url: string, init?: RequestInit): Promise<Response> => {
    this.requests.push(url);
    if (this.offline) throw new TypeError('Failed to fetch');
    if (this.refuse.has(url)) return new Response('', { status: this.refuse.get(url) });
    const size = sizeOf(url) - (this.short.has(url) ? 1 : 0);
    return new Response(new ReadableStream({
      start: (controller) => {
        controller.enqueue(new Uint8Array(Math.floor(size / 2)));
        const timer = setInterval(() => {
          if (init?.signal?.aborted) {
            this.aborted.push(url);
            controller.error(new DOMException('Aborted', 'AbortError'));
          } else if (this.drop.has(url)) controller.error(new TypeError('network error'));
          else if (this.hold.has(url)) return;
          else {
            controller.enqueue(new Uint8Array(size - Math.floor(size / 2)));
            controller.close();
          }
          clearInterval(timer);
        }, 1);
      },
    }));
  };
}
