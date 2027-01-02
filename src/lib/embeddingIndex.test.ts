import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetEmbeddingModel, stubEmbeddingDevice, type FakeEmbeddingDevice } from '@/test/fakeEmbeddingWorker';
import { waitSoon } from '@/test/waitSoon';
import { deleteModelVectors, getVectors } from './embeddingCache';
import { embedForRewrite, fillVectors } from './embeddingIndex';
import { subscribeEmbeddingModelState } from './embeddingModelState';
import { disposeEmbeddingModel, isEmbeddingModelReady, leaveEmbeddingModelLoad, loadEmbeddingModel } from './embeddingWorkerClient';
import { EMBEDDING_MODEL_ID, vectorKey } from './memoryRelevance';
import { withTimeout } from './withTimeout';

const bound = vi.hoisted(() => ({ ms: 10_000 }));
vi.mock('./memoryRelevance', async (importOriginal) => ({
  ...await importOriginal<typeof import('./memoryRelevance')>(),
  get REWRITE_EMBED_BOUND_MS() { return bound.ms; },
}));

const TEXTS = Array.from({ length: 10 }, (_, i) => `memory ${i}`);
const KEYS = TEXTS.map(vectorKey);
const QUERY = 'who they are now';

let device: FakeEmbeddingDevice;
beforeEach(async () => {
  bound.ms = 10_000;
  await deleteModelVectors(EMBEDDING_MODEL_ID);
  device = stubEmbeddingDevice({ cached: true });
  device.vectorOf = (text) => Float32Array.of(text.length, 1);
});
afterEach(async () => {
  device.silentOn = null;
  await resetEmbeddingModel();
  vi.unstubAllGlobals();
});

const embeds = () => device.posted.filter(({ cmd }) => cmd === 'embed');
/** The answer, or 'late' after a second: one batch's own bound is longer. */
const soon = (ranked: Promise<Float32Array | null>) => withTimeout(ranked, 1000, 'late');
const start = (over: Partial<Parameters<typeof embedForRewrite>[0]> = {}) => {
  const vectors = new Map<string, Float32Array>();
  return { vectors, ranked: embedForRewrite({ query: QUERY, texts: TEXTS, vectors, signal: new AbortController().signal, ...over }) };
};

it('fillVectors embeds only what is neither at hand nor stored', async () => {
  await loadEmbeddingModel('game');
  await fillVectors(new Map([[KEYS[0], TEXTS[0]]]), new Map());
  const vectors = new Map([[KEYS[1], Float32Array.of(5, 5)]]);
  await fillVectors(new Map(KEYS.slice(0, 3).map((key, i) => [key, TEXTS[i]])), vectors);
  expect(embeds().map(({ texts }) => texts)).toEqual([[TEXTS[0]], [TEXTS[2]]]);
  expect([...vectors.keys()].sort()).toEqual(KEYS.slice(0, 3).sort());
  expect(vectors.get(KEYS[1])).toEqual(Float32Array.of(5, 5));
});

it('fillVectors does not open a model again that closed while it read the stored vectors', async () => {
  await loadEmbeddingModel('recall');
  const filling = fillVectors(new Map([[KEYS[0], TEXTS[0]]]), new Map());
  await disposeEmbeddingModel('recall');
  await filling;
  expect(embeds()).toEqual([]);
  expect(device.workers()).toBe(1);
});

describe('embedForRewrite', () => {
  it('answers the query’s vector once every text has one, and releases the model', async () => {
    const { vectors, ranked } = start();
    expect(await ranked).toEqual(Float32Array.of(QUERY.length, 1));
    expect([...vectors.keys()].sort()).toEqual([...KEYS].sort());
    expect(isEmbeddingModelReady()).toBe(false);
  });

  it('does not open the model with nothing to rank', async () => {
    expect(await start({ texts: [] }).ranked).toBeNull();
    expect(device.loads()).toBe(0);
  });

  it('ends at its bound, and what was embedded by then is stored', async () => {
    bound.ms = 200;
    // The second batch hangs.
    device.vectorOf = (text) => {
      if (text === TEXTS[7]) device.silentOn = 'embed';
      return Float32Array.of(1, 1);
    };
    expect(await soon(start().ranked)).toBeNull();
    expect(embeds()).toHaveLength(2);
    expect([...(await getVectors(KEYS)).keys()].sort()).toEqual(KEYS.slice(0, 8).sort());
  });

  it('stops at once on a cancel', async () => {
    device.silentOn = 'embed';
    const cancel = new AbortController();
    const { ranked } = start({ signal: cancel.signal });
    await waitSoon(() => expect(embeds()).toHaveLength(1));
    cancel.abort();
    expect(await soon(ranked)).toBeNull();
    expect(isEmbeddingModelReady()).toBe(false);
  });

  it('opens nothing when a cancel comes during the look into the cache', async () => {
    const cancel = new AbortController();
    const { ranked } = start({ signal: cancel.signal });
    cancel.abort();
    expect(await ranked).toBeNull();
    await new Promise((resolve) => { setTimeout(resolve, 30); });
    expect(device.loads()).toBe(0);
  });

  it('does not open the model again when it dies before the first embed', async () => {
    const unsubscribe = subscribeEmbeddingModelState(() => { if (isEmbeddingModelReady()) device.crash(); });
    expect(await start().ranked).toBeNull();
    unsubscribe();
    expect(device.workers()).toBe(1);
  });

  it('leaves a download alone that goes on after the help window let go of it', async () => {
    device.cached = [];
    const help = loadEmbeddingModel('help');
    await waitSoon(() => expect(device.loads()).toBe(1));
    leaveEmbeddingModelLoad('help');
    expect(await start().ranked).toBeNull();
    device.finish();
    await help;
    expect(isEmbeddingModelReady()).toBe(true);
  });
});
