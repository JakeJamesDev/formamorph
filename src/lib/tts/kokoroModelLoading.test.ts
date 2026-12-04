import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const loadModel = vi.hoisted(() => vi.fn());
const loadTokenizer = vi.hoisted(() => vi.fn());
vi.mock('@huggingface/transformers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@huggingface/transformers')>()),
  StyleTextToSpeech2Model: { from_pretrained: loadModel },
  AutoTokenizer: { from_pretrained: loadTokenizer },
}));

import { KokoroClient, KOKORO_MODEL_ID, KOKORO_MODEL_REVISION } from './kokoroClient';

const official = (file: string) => `https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/${file}`;
const OFFICIAL_MODEL_FILES = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model.onnx'].map(official);
const HOSTED_MODEL = `https://huggingface.co/${KOKORO_MODEL_ID}/resolve/${KOKORO_MODEL_REVISION}/onnx/model.onnx`;
const EMBEDDING_FILE = 'https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/main/onnx/model_quantized.onnx';
const VOICE = official('voices/af_heart.bin');

/** Browser caches by name, each a set of stored URLs. */
function stubCaches(stores: Record<string, Set<string>>) {
  const opened: string[] = [];
  vi.stubGlobal('caches', {
    open: async (name: string) => {
      opened.push(name);
      const store = (stores[name] ??= new Set());
      return { delete: async (url: string) => store.delete(url) };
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

  it('keeps the earlier files when the hosted model does not load', async () => {
    const stores = { 'transformers-cache': new Set(OFFICIAL_MODEL_FILES) };
    stubCaches(stores);
    loadModel.mockRejectedValue(new Error('offline'));

    await expect(KokoroClient.load()).rejects.toThrow('offline');

    expect([...stores['transformers-cache']]).toEqual(OFFICIAL_MODEL_FILES);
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
