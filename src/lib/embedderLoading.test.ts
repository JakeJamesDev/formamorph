import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env, type ProgressInfo } from '@huggingface/transformers';
import { loadEmbedder } from './embedder';
import { EMBEDDING_MODEL_FILES, EMBEDDING_WEIGHTS_FILE, embeddingFileUrl } from './embeddingModelFiles';
import modelPin from './embeddingModelPin.json';

// The real transformers.js loads here, as in the browser worker: the browser cache, no file cache, no real
// network. The graph file is a stand-in, so a load that gets every file still ends at the runtime's own error.
const saved = { useBrowserCache: env.useBrowserCache, useFSCache: env.useFSCache, allowLocalModels: env.allowLocalModels };
const GRAPH = 'onnx/model_quantized.onnx';
const TOKENIZER = JSON.stringify({
  version: '1.0', added_tokens: [], normalizer: null, pre_tokenizer: null, post_processor: null, decoder: null,
  model: { type: 'WordPiece', unk_token: '[UNK]', continuing_subword_prefix: '##', max_input_chars_per_word: 100, vocab: { '[UNK]': 0 } },
});
const CONTENT: Record<string, string> = {
  'config.json': JSON.stringify({ model_type: 'bert', 'transformers.js_config': { use_external_data_format: { 'model_quantized.onnx': 1 } } }),
  'tokenizer.json': TOKENIZER,
  'tokenizer_config.json': JSON.stringify({ tokenizer_class: 'BertTokenizer' }),
  [GRAPH]: 'not a graph',
  [EMBEDDING_WEIGHTS_FILE]: 'w'.repeat(500),
};
const ADDRESSES = EMBEDDING_MODEL_FILES.map(embeddingFileUrl);

let store: Map<string, Response>;
/** The download of these addresses fails, by how. */
let broken: Map<string, 'offline' | 'missing' | 'cut' | 'short'>;
let downloads: string[];
let unhandled: unknown[];
const onUnhandled = (reason: unknown) => { unhandled.push(reason); };

beforeEach(() => {
  store = new Map();
  broken = new Map();
  downloads = [];
  unhandled = [];
  Object.assign(env, { useBrowserCache: true, useFSCache: false, allowLocalModels: false });
  vi.stubGlobal('caches', {
    open: async () => ({
      match: async (key: string) => store.get(key)?.clone(),
      put: async (key: string, response: Response) => { store.set(key, response); },
    }),
  });
  vi.stubGlobal('fetch', async (url: string) => {
    downloads.push(url);
    // Later than the calls around it, as a network answer is.
    await new Promise((resolve) => { setTimeout(resolve, 5); });
    const how = broken.get(url);
    if (how === 'offline') throw new TypeError('Failed to fetch');
    if (how === 'missing') return new Response('', { status: 404 });
    const content = CONTENT[EMBEDDING_MODEL_FILES.find((file) => embeddingFileUrl(file) === url)!];
    if (how === 'cut') {
      let sent = false;
      const body = new ReadableStream({
        pull: (controller) => {
          if (sent) return controller.error(new TypeError('network error'));
          sent = true;
          controller.enqueue(new TextEncoder().encode(content.slice(0, 5)));
        },
      });
      return new Response(body, { headers: { 'content-length': String(content.length) } });
    }
    return new Response(how === 'short' ? content.slice(0, 5) : content, { headers: { 'content-length': String(content.length) } });
  });
  process.on('unhandledRejection', onUnhandled);
});
afterEach(() => {
  process.off('unhandledRejection', onUnhandled);
  Object.assign(env, saved);
  vi.unstubAllGlobals();
});

const load = (onProgress?: (info: ProgressInfo) => void) => loadEmbedder({ onProgress });

describe('a model load in the browser', () => {
  it('asks for every model file at the pinned address, and keeps each in the browser cache there', async () => {
    await expect(load()).rejects.toThrow();
    expect([...downloads].sort()).toEqual([...ADDRESSES].sort());
    expect([...store.keys()].sort()).toEqual([...ADDRESSES].sort());
    for (const address of ADDRESSES) expect(address).toContain(`/${modelPin.repo}/resolve/${modelPin.revision}/`);
    expect(await store.get(embeddingFileUrl(EMBEDDING_WEIGHTS_FILE))!.clone().text()).toBe(CONTENT[EMBEDDING_WEIGHTS_FILE]);
  });

  it('opens the files again with no network', async () => {
    await expect(load()).rejects.toThrow();
    ADDRESSES.forEach((address) => broken.set(address, 'offline'));
    downloads = [];
    await expect(load()).rejects.not.toThrow('Failed to fetch');
    expect(downloads).toEqual([]);
  });

  it('reports the bytes of the graph file and of the weights file', async () => {
    const last = new Map<string, number[]>();
    await expect(load((info) => {
      if (info.status === 'progress') last.set(info.file, [info.loaded, info.total]);
    })).rejects.toThrow();
    const sizeOf = (file: string) => [CONTENT[file].length, CONTENT[file].length];
    expect(last.get(EMBEDDING_WEIGHTS_FILE)).toEqual(sizeOf(EMBEDDING_WEIGHTS_FILE));
    expect([...last].find(([file]) => file.endsWith(GRAPH))?.[1]).toEqual(sizeOf(GRAPH));
  });

  it.each([GRAPH, EMBEDDING_WEIGHTS_FILE].flatMap((file) => (['offline', 'missing', 'cut'] as const).map((how) => [file, how] as const)))(
    'rejects when %s is %s, with no unhandled rejection, and a retry gets it',
    async (file, how) => {
      const address = embeddingFileUrl(file);
      broken.set(address, how);
      await expect(load()).rejects.toThrow(how === 'missing' ? address : /fetch|network/);
      await new Promise((resolve) => { setTimeout(resolve, 20); });
      expect(unhandled).toEqual([]);
      expect(store.has(address)).toBe(false);

      broken.clear();
      await expect(load()).rejects.toThrow();
      expect(store.has(address)).toBe(true);
    },
  );

  it('rejects a weights file that ends early, keeps no part of it, and a retry gets it', async () => {
    const address = embeddingFileUrl(EMBEDDING_WEIGHTS_FILE);
    broken.set(address, 'short');
    await expect(load()).rejects.toThrow('5 of 500 bytes');
    expect(store.has(address)).toBe(false);

    broken.clear();
    await expect(load()).rejects.toThrow();
    expect(await store.get(address)!.clone().text()).toBe(CONTENT[EMBEDDING_WEIGHTS_FILE]);
  });

  it('starts no weights download when the tokenizer fails', async () => {
    broken.set(embeddingFileUrl('tokenizer.json'), 'offline');
    await expect(load()).rejects.toThrow('Failed to fetch');
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(downloads).not.toContain(embeddingFileUrl(EMBEDDING_WEIGHTS_FILE));
  });

  it('gets its files where the browser refuses the cache', async () => {
    vi.stubGlobal('caches', { open: async () => { throw new DOMException('denied', 'SecurityError'); } });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    broken.set(embeddingFileUrl(EMBEDDING_WEIGHTS_FILE), 'offline');
    await expect(load()).rejects.toThrow('Failed to fetch');
    expect(unhandled).toEqual([]);
    warn.mockRestore();
  });
});
