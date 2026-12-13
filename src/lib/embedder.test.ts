import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pipeline } from '@huggingface/transformers';
import { loadEmbedder, type EmbedRole } from './embedder';

/** Stands in for the model: two numbers for each text, its length and its place in the batch. */
const extractor = vi.hoisted(() => Object.assign(
  vi.fn(async (texts: string[], _options: { pooling: string; normalize: boolean }) => ({ dims: [texts.length, 2], data: Float32Array.from(texts.flatMap((text, at) => [text.length, at])), dispose: () => {} })),
  { dispose: vi.fn(async () => {}) },
));
vi.mock('@huggingface/transformers', () => ({ pipeline: vi.fn(async () => extractor) }));

beforeEach(() => { extractor.mockClear(); });

describe('loadEmbedder', () => {
  it('gives one vector per text in order, each in its own buffer', async () => {
    const { embed } = await loadEmbedder();
    const vectors = await embed(['a', 'bcd'], 'document');
    expect(vectors.map((vector) => [...vector])).toEqual([[1, 0], [3, 1]]);
    expect(vectors.map((vector) => vector.buffer.byteLength)).toEqual([8, 8]);
  });

  it('runs no model call for no texts', async () => {
    const { embed } = await loadEmbedder();
    expect(await embed([], 'query')).toEqual([]);
    expect(extractor).not.toHaveBeenCalled();
  });

  it('refuses a call that names no role, as a probe outside the typecheck can make', async () => {
    const { embed } = await loadEmbedder();
    await expect(embed(['a'], undefined as unknown as EmbedRole)).rejects.toThrow('Unknown embed role');
    expect(extractor).not.toHaveBeenCalled();
  });

  it('asks the model for mean-pooled, normalized vectors', async () => {
    const { embed } = await loadEmbedder();
    await embed(['a'], 'query');
    expect(extractor).toHaveBeenCalledWith(['a'], { pooling: 'mean', normalize: true });
  });

  it('runs on the device the caller names', async () => {
    await loadEmbedder({ device: 'wasm' });
    expect(vi.mocked(pipeline).mock.lastCall?.[2]).toMatchObject({ device: 'wasm' });
  });
});
