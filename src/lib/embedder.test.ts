import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AutoModel, AutoTokenizer, env } from '@huggingface/transformers';
import { loadEmbedder, type EmbedRole } from './embedder';
import modelPin from './embeddingModelPin.json';

const PREFIX = 'Represent this sentence for searching relevant passages: ';

/** Stands in for the model: a text of n characters gives the sentence output (3n, 4n), and a token output beside it. */
const fake = vi.hoisted(() => {
  const dispose = vi.fn();
  const tokenizer = vi.fn((texts: string[], _options: object) => ({ texts }));
  const model = Object.assign(
    vi.fn(async ({ texts }: { texts: string[] }) => ({
      last_hidden_state: { dims: [texts.length, 1, 2], data: Float32Array.from(texts.flatMap(() => [1, 0])), dispose },
      sentence_embedding: { dims: [texts.length, 2], data: Float32Array.from(texts.flatMap((text) => [3 * text.length, 4 * text.length])), dispose },
    })),
    { dispose: vi.fn(async () => {}) },
  );
  return { dispose, tokenizer, model };
});
vi.mock('@huggingface/transformers', () => ({
  env: { useFSCache: true },
  AutoTokenizer: { from_pretrained: vi.fn(async () => fake.tokenizer) },
  AutoModel: { from_pretrained: vi.fn(async () => fake.model) },
}));

beforeEach(() => { vi.clearAllMocks(); });

describe('the second weights file in the browser', () => {
  afterEach(() => {
    env.useFSCache = true;
    vi.unstubAllGlobals();
  });

  it('counts as arrived when the browser cache holds it, so the progress of a resumed download is true', async () => {
    env.useFSCache = false;
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    vi.stubGlobal('caches', { open: async () => ({ match: async () => new Response(new Uint8Array(300)) }) });
    const onProgress = vi.fn();
    await loadEmbedder({ onProgress });
    expect(onProgress).toHaveBeenCalledWith(expect.objectContaining({ status: 'progress', file: 'onnx/model_quantized.onnx_data', loaded: 300, total: 300 }));
    expect(request).not.toHaveBeenCalled();
  });
});

describe('loadEmbedder', () => {
  it('gives each text the sentence output, scaled to length 1, in its own buffer', async () => {
    const { embed } = await loadEmbedder();
    const vectors = await embed(['a', 'bcd'], 'document');
    for (const vector of vectors) {
      expect(vector[0]).toBeCloseTo(0.6, 6);
      expect(vector[1]).toBeCloseTo(0.8, 6);
      expect(vector.buffer.byteLength).toBe(8);
    }
    expect(vectors).toHaveLength(2);
  });

  it('puts the prefix before a query, and nothing before a document', async () => {
    const { embed } = await loadEmbedder();
    await embed(['a', 'b'], 'query');
    await embed(['a', 'b'], 'document');
    expect(fake.tokenizer.mock.calls.map(([texts]) => texts)).toEqual([[`${PREFIX}a`, `${PREFIX}b`], ['a', 'b']]);
    expect(fake.tokenizer.mock.lastCall?.[1]).toEqual({ padding: true, truncation: true });
  });

  it('frees every output of a call', async () => {
    const { embed } = await loadEmbedder();
    await embed(['a'], 'document');
    expect(fake.dispose).toHaveBeenCalledTimes(2);
  });

  it('runs no model call for no texts', async () => {
    const { embed } = await loadEmbedder();
    expect(await embed([], 'query')).toEqual([]);
    expect(fake.model).not.toHaveBeenCalled();
  });

  it('refuses a call that names no role, as a probe outside the typecheck can make', async () => {
    const { embed } = await loadEmbedder();
    await expect(embed(['a'], undefined as unknown as EmbedRole)).rejects.toThrow('Unknown embed role');
    expect(fake.model).not.toHaveBeenCalled();
  });

  it('loads the pinned q8 copy on the device the caller names', async () => {
    expect(env.useFSCache).toBe(true);
    await loadEmbedder({ device: 'wasm' });
    expect(vi.mocked(AutoModel.from_pretrained).mock.lastCall).toMatchObject([modelPin.repo, { revision: modelPin.revision, dtype: 'q8', device: 'wasm' }]);
    expect(vi.mocked(AutoTokenizer.from_pretrained).mock.lastCall).toMatchObject([modelPin.repo, { revision: modelPin.revision }]);
  });
});
