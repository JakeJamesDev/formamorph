import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const loadModel = vi.hoisted(() => vi.fn());
const loadTokenizer = vi.hoisted(() => vi.fn());
vi.mock('@huggingface/transformers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@huggingface/transformers')>()),
  StyleTextToSpeech2Model: { from_pretrained: loadModel },
  AutoTokenizer: { from_pretrained: loadTokenizer },
}));

import { embeddingFileUrl, EMBEDDING_WEIGHTS_FILE } from '../embeddingModelFiles';
import { KokoroClient, KOKORO_MODEL_ID, KOKORO_MODEL_REVISION } from './kokoroClient';

const official = (file: string) => `https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/${file}`;
const OFFICIAL_MODEL_FILES = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model.onnx'].map(official);
const HOSTED_MODEL = `https://huggingface.co/${KOKORO_MODEL_ID}/resolve/${KOKORO_MODEL_REVISION}/onnx/model.onnx`;
const EMBEDDING_FILE = embeddingFileUrl(EMBEDDING_WEIGHTS_FILE);
const VOICE = official('voices/af_heart.bin');
const OFFICIAL_MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';

/** Browser caches by name, each a set of stored URLs. */
function stubCaches(stores: Record<string, Set<string>>) {
  const opened: string[] = [];
  vi.stubGlobal('caches', {
    open: async (name: string) => {
      opened.push(name);
      const store = (stores[name] ??= new Set());
      return {
        delete: async (url: string) => store.delete(url),
        match: async (url: string) => (store.has(url) ? new Response('cached') : undefined),
      };
    },
  });
  return opened;
}

beforeEach(() => {
  loadModel.mockReset().mockResolvedValue(Object.assign(vi.fn(), { dispose: vi.fn() }));
  loadTokenizer.mockReset().mockResolvedValue(vi.fn());
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('KokoroClient.load', () => {
  it('loads the hosted model and its tokenizer at the pinned revision', async () => {
    stubCaches({});

    const client = await KokoroClient.load({ dtype: 'fp32', device: 'webgpu' });

    expect(loadModel).toHaveBeenCalledWith(KOKORO_MODEL_ID, { dtype: 'fp32', device: 'webgpu', revision: KOKORO_MODEL_REVISION, progress_callback: undefined });
    expect(loadTokenizer).toHaveBeenCalledWith(KOKORO_MODEL_ID, { revision: KOKORO_MODEL_REVISION, progress_callback: undefined });
    expect(client.model).toBe(await loadModel.mock.results[0].value);
  });

  it('reports the bytes read across the model and tokenizer files, and ignores events without bytes', async () => {
    stubCaches({});
    type Callback = (info: Record<string, unknown>) => void;
    loadModel.mockImplementation(async (_id: string, options: { progress_callback: Callback }) => {
      options.progress_callback({ status: 'initiate', file: 'onnx/model.onnx' });
      options.progress_callback({ status: 'progress', file: 'onnx/model.onnx', loaded: 100, total: 1000 });
      options.progress_callback({ status: 'progress', file: 'onnx/model.onnx', loaded: 400, total: 1000 });
      options.progress_callback({ status: 'done', file: 'onnx/model.onnx' });
      return Object.assign(vi.fn(), { dispose: vi.fn() });
    });
    loadTokenizer.mockImplementation(async (_id: string, options: { progress_callback: Callback }) => {
      options.progress_callback({ status: 'progress', file: 'tokenizer.json', loaded: 50, total: 50 });
      return vi.fn();
    });
    const seen: unknown[] = [];

    await KokoroClient.load({ onProgress: (progress) => seen.push(progress) });

    expect(seen).toEqual([
      { loaded: 100, total: 1000 },
      { loaded: 400, total: 1000 },
      { loaded: 450, total: 1050 },
    ]);
  });

  it('reports a download of thousands of chunks a few hundred times, ending on the full size', async () => {
    stubCaches({});
    const total = 325534541;
    const chunk = 65536;
    loadModel.mockImplementation(async (_id: string, options: { progress_callback: (info: Record<string, unknown>) => void }) => {
      for (let loaded = chunk; loaded < total; loaded += chunk) options.progress_callback({ status: 'progress', file: 'onnx/model.onnx', loaded, total });
      options.progress_callback({ status: 'progress', file: 'onnx/model.onnx', loaded: total, total });
      return Object.assign(vi.fn(), { dispose: vi.fn() });
    });
    const seen: { loaded: number; total: number }[] = [];

    await KokoroClient.load({ onProgress: (progress) => seen.push(progress) });

    expect(seen.length).toBeGreaterThan(100);
    expect(seen.length).toBeLessThan(250);
    expect(seen.at(-1)).toEqual({ loaded: total, total });
    const gaps = seen.slice(1).map((p, i) => p.loaded - seen[i].loaded);
    expect(Math.max(...gaps)).toBeLessThan(total * 0.01);
  });

  it('asks the library for no progress when the caller wants none', async () => {
    stubCaches({});

    await KokoroClient.load();

    expect(loadModel.mock.calls[0][1].progress_callback).toBeUndefined();
  });

  it('removes the official model files an earlier build cached, and nothing else', async () => {
    const stores = {
      'transformers-cache': new Set([...OFFICIAL_MODEL_FILES, HOSTED_MODEL, EMBEDDING_FILE]),
      'kokoro-voices': new Set([VOICE]),
    };
    stubCaches(stores);

    await KokoroClient.load();

    expect([...stores['transformers-cache']].sort()).toEqual([HOSTED_MODEL, EMBEDDING_FILE].sort());
    expect([...stores['kokoro-voices']]).toEqual([VOICE]);
  });

  it('loads the cached official model when the hosted one does not load, and keeps its files', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const stores = { 'transformers-cache': new Set(OFFICIAL_MODEL_FILES) };
    stubCaches(stores);
    const officialModel = Object.assign(vi.fn(), { dispose: vi.fn() });
    loadModel.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(officialModel);

    const client = await KokoroClient.load({ dtype: 'fp32', device: 'webgpu' });

    expect(client.model).toBe(officialModel);
    expect(loadModel).toHaveBeenLastCalledWith(OFFICIAL_MODEL_ID, { dtype: 'fp32', device: 'webgpu', revision: undefined, progress_callback: undefined });
    expect(loadTokenizer).toHaveBeenLastCalledWith(OFFICIAL_MODEL_ID, { revision: undefined, progress_callback: undefined });
    expect([...stores['transformers-cache']]).toEqual(OFFICIAL_MODEL_FILES);
    warn.mockRestore();
  });

  it('fails with the hosted error when an official file is missing from the cache, without a second load', async () => {
    const stores = { 'transformers-cache': new Set(OFFICIAL_MODEL_FILES.slice(0, 3)) };
    stubCaches(stores);
    loadModel.mockRejectedValue(new Error('offline'));

    await expect(KokoroClient.load()).rejects.toThrow('offline');

    expect(loadModel).toHaveBeenCalledTimes(1);
    expect(loadModel).toHaveBeenCalledWith(KOKORO_MODEL_ID, expect.anything());
  });

  it('fails with the hosted error when the cached official model fails as well, and keeps its files', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const stores = { 'transformers-cache': new Set(OFFICIAL_MODEL_FILES) };
    stubCaches(stores);
    loadModel.mockRejectedValueOnce(new Error('device lost')).mockRejectedValueOnce(new Error('second failure'));

    await expect(KokoroClient.load()).rejects.toThrow('device lost');

    expect(loadModel).toHaveBeenCalledTimes(2);
    expect([...stores['transformers-cache']]).toEqual(OFFICIAL_MODEL_FILES);
    warn.mockRestore();
  });

  it('fails with the hosted error where there is no browser cache', async () => {
    vi.stubGlobal('caches', undefined);
    loadModel.mockRejectedValue(new Error('offline'));

    await expect(KokoroClient.load()).rejects.toThrow('offline');

    expect(loadModel).toHaveBeenCalledTimes(1);
  });

  it('still loads when the browser cache cannot be opened', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('caches', { open: async () => { throw new Error('blocked'); } });

    await expect(KokoroClient.load()).resolves.toBeInstanceOf(KokoroClient);

    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('loads without a warning where there is no browser cache', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('caches', undefined);

    await expect(KokoroClient.load()).resolves.toBeInstanceOf(KokoroClient);

    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
