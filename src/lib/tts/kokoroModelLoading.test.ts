import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const loadModel = vi.hoisted(() => vi.fn());
const loadTokenizer = vi.hoisted(() => vi.fn());
vi.mock('@huggingface/transformers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@huggingface/transformers')>()),
  StyleTextToSpeech2Model: { from_pretrained: loadModel },
  AutoTokenizer: { from_pretrained: loadTokenizer },
}));

import { AutoConfig, env } from '@huggingface/transformers';
import { embeddingFileUrl, EMBEDDING_WEIGHTS_FILE, MODEL_CACHE_NAME } from '../embeddingModelFiles';
import { KokoroClient } from './kokoroClient';
import { KOKORO_MODEL_ID, KOKORO_MODEL_REVISION, kokoroFileUrl } from './kokoroModelFiles';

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

describe('the speech library', () => {
  it('opens a file the app cached at its pinned address, with no request', async () => {
    const request = vi.fn(async () => new Response('', { status: 404 }));
    vi.stubGlobal('fetch', request);
    vi.stubGlobal('caches', {
      open: async (name: string) => ({
        match: async (url: string) => (name === MODEL_CACHE_NAME && url === kokoroFileUrl('config.json')
          ? new Response('{"model_type":"style_text_to_speech_2"}') : undefined),
      }),
    });
    const { useBrowserCache } = env;
    env.useBrowserCache = true;
    try {
      const config = await AutoConfig.from_pretrained(KOKORO_MODEL_ID, { revision: KOKORO_MODEL_REVISION });
      expect(config).toMatchObject({ model_type: 'style_text_to_speech_2' });
      expect(request).not.toHaveBeenCalled();
    } finally {
      env.useBrowserCache = useBrowserCache;
    }
  });
});

describe('KokoroClient.load', () => {
  it('loads the hosted model and its tokenizer at the pinned revision', async () => {
    stubCaches({});

    const client = await KokoroClient.load({ dtype: 'fp32', device: 'webgpu' });

    expect(loadModel).toHaveBeenCalledWith(KOKORO_MODEL_ID, { dtype: 'fp32', device: 'webgpu', revision: KOKORO_MODEL_REVISION });
    expect(loadTokenizer).toHaveBeenCalledWith(KOKORO_MODEL_ID, { revision: KOKORO_MODEL_REVISION });
    expect(client.model).toBe(await loadModel.mock.results[0].value);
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
    expect(loadModel).toHaveBeenLastCalledWith(OFFICIAL_MODEL_ID, { dtype: 'fp32', device: 'webgpu', revision: undefined });
    expect(loadTokenizer).toHaveBeenLastCalledWith(OFFICIAL_MODEL_ID, { revision: undefined });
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
