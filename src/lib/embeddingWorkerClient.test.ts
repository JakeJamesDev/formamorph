import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetEmbeddingModel, stubEmbeddingDevice, type FakeEmbeddingDevice } from '@/test/fakeEmbeddingWorker';
import { embeddingModelState, IDLE_EMBEDDING_MODEL, subscribeEmbeddingModelState } from './embeddingModelState';
import {
  disposeEmbeddingModel, embedTexts, EMBEDDING_MODEL_FILES, embeddingCacheKey, isEmbeddingModelReady, leaveEmbeddingModelLoad,
  loadEmbeddingModel, openCachedEmbeddingModel,
} from './embeddingWorkerClient';

const ALL_FILES = EMBEDDING_MODEL_FILES.map(embeddingCacheKey);
const MB = 1048576;

let device: FakeEmbeddingDevice;
beforeEach(() => { device = stubEmbeddingDevice(); });
afterEach(async () => {
  vi.useRealTimers();
  device.silentOn = null;
  await resetEmbeddingModel();
  vi.unstubAllGlobals();
});

/** Waits until the worker has been asked for this many loads. */
const loadsPosted = (count: number) => vi.waitFor(() => expect(device.loads()).toBe(count));

describe('embedTexts', () => {
  it('rejects after the bound when the worker never answers, and leaves no timer', async () => {
    vi.useFakeTimers();
    device.silentOn = 'embed';
    const pending = embedTexts(['hello'], 'query', 500);
    const outcome = expect(pending).rejects.toThrow('timed out after 500 ms');
    await vi.advanceTimersByTimeAsync(500);
    await outcome;
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['query', 'document'] as const)('tells the worker that its texts are a %s', async (role) => {
    await embedTexts(['hello'], role);
    expect(device.posted).toMatchObject([{ cmd: 'embed', texts: ['hello'], role }]);
  });

  it('takes no call without a role', () => {
    // Never run: the typecheck fails when the directive has no error to expect.
    const unnamed = () => [
      // @ts-expect-error -- the role is missing
      embedTexts(['hello']),
      // @ts-expect-error -- the bound is not a role
      embedTexts(['hello'], 500),
    ];
    expect(unnamed).toBeTypeOf('function');
  });
});

describe('openCachedEmbeddingModel', () => {
  it('opens the model from the browser cache when every file is there', async () => {
    device.cached = ALL_FILES;
    expect(await openCachedEmbeddingModel('help')).toBe(true);
    expect(device.openCache).toHaveBeenCalledWith('transformers-cache');
    expect(device.workers()).toBe(1);
    expect(device.posted.map(({ cmd }) => cmd)).toEqual(['load']);
    expect(isEmbeddingModelReady()).toBe(true);
  });

  it.each(ALL_FILES)('starts no worker, so no download, when the cache lacks %s', async (missing) => {
    device.cached = ALL_FILES.filter((key) => key !== missing);
    expect(await openCachedEmbeddingModel('help')).toBe(false);
    expect(device.workers()).toBe(0);
    expect(isEmbeddingModelReady()).toBe(false);
  });

  it('starts no worker where the browser has no cache storage', async () => {
    vi.stubGlobal('caches', undefined);
    expect(await openCachedEmbeddingModel('help')).toBe(false);
    expect(device.workers()).toBe(0);
  });

  it('starts no worker when the cache storage refuses to open', async () => {
    vi.stubGlobal('caches', { open: async () => { throw new DOMException('denied', 'SecurityError'); } });
    expect(await openCachedEmbeddingModel('help')).toBe(false);
    expect(device.workers()).toBe(0);
  });

  it('reads no cache and asks no worker once the model is loaded', async () => {
    device.cached = ALL_FILES;
    await openCachedEmbeddingModel('help');
    device.openCache.mockClear();
    expect(await openCachedEmbeddingModel('help')).toBe(true);
    expect(device.openCache).not.toHaveBeenCalled();
    expect(device.posted).toHaveLength(1);
  });

  it('answers false during a download, without waiting for it', async () => {
    const download = loadEmbeddingModel('help');
    await loadsPosted(1);
    expect(await openCachedEmbeddingModel('help')).toBe(false);
    device.finish();
    await download;
    expect(await openCachedEmbeddingModel('help')).toBe(true);
    expect(device.loads()).toBe(1);
  });
});

describe('the shared download', () => {
  it('is joined by a second request, and the progress of all its files is one sum', async () => {
    const first = loadEmbeddingModel('game');
    await loadsPosted(1);
    const second = loadEmbeddingModel('help');
    device.report(3 * MB, 20 * MB, 'model.onnx');
    device.report(1 * MB, 2 * MB, 'tokenizer.json');
    expect(embeddingModelState()).toEqual({ downloading: true, progress: { loaded: 4 * MB, total: 22 * MB }, error: null });

    device.finish();
    await Promise.all([first, second]);
    expect(device.loads()).toBe(1);
    expect(isEmbeddingModelReady()).toBe(true);
    expect(embeddingModelState()).toEqual(IDLE_EMBEDDING_MODEL);
  });

  it('tells its readers at most once for each percent', async () => {
    const download = loadEmbeddingModel('game');
    await loadsPosted(1);
    const told = vi.fn();
    const stop = subscribeEmbeddingModelState(told);
    for (let chunk = 1; chunk <= 1000; chunk++) device.report(chunk * 1024, 1000 * 1024);
    stop();
    expect(told.mock.calls.length).toBeLessThanOrEqual(101);
    expect(embeddingModelState().progress).toEqual({ loaded: 1000 * 1024, total: 1000 * 1024 });
    device.finish();
    await download;
  });

  it('fails for everyone who waits, and the next request starts a new one', async () => {
    const both = Promise.allSettled([loadEmbeddingModel('game'), loadEmbeddingModel('help')]);
    await loadsPosted(1);
    device.report(MB, 2 * MB);
    device.fail('network down');
    expect((await both).map(({ status }) => status)).toEqual(['rejected', 'rejected']);
    expect(embeddingModelState()).toEqual({ downloading: false, progress: null, error: 'network down' });

    const retry = loadEmbeddingModel('game');
    await loadsPosted(2);
    expect(embeddingModelState()).toEqual({ downloading: true, progress: null, error: null });
    device.finish();
    await retry;
    expect(isEmbeddingModelReady()).toBe(true);
  });

  it('shows no download while the model opens from the browser cache, and shows the error when it cannot open', async () => {
    device.cached = ALL_FILES;
    device.holdLoads = true;
    const open = loadEmbeddingModel('game');
    const outcome = expect(open).rejects.toThrow('bad file');
    await loadsPosted(1);
    device.report(MB, 2 * MB);
    expect(embeddingModelState()).toEqual(IDLE_EMBEDDING_MODEL);
    device.fail('bad file');
    await outcome;
    expect(embeddingModelState().error).toBe('bad file');
  });
});

describe('disposeEmbeddingModel during a download', () => {
  it('stops a download that nobody else waits for, and leaves no error', async () => {
    const download = loadEmbeddingModel('game');
    const outcome = expect(download).rejects.toThrow();
    await loadsPosted(1);
    device.report(MB, 2 * MB);
    await disposeEmbeddingModel('game');
    await outcome;
    expect(embeddingModelState()).toEqual(IDLE_EMBEDDING_MODEL);
    expect(isEmbeddingModelReady()).toBe(false);
  });

  it('leaves a download that another user waits for', async () => {
    void loadEmbeddingModel('game');
    const help = loadEmbeddingModel('help');
    await loadsPosted(1);
    await disposeEmbeddingModel('game');
    expect(embeddingModelState().downloading).toBe(true);
    device.finish();
    await help;
    expect(isEmbeddingModelReady()).toBe(true);
  });

  it('stops a download whose other user left', async () => {
    const both = Promise.allSettled([loadEmbeddingModel('game'), loadEmbeddingModel('help')]);
    await loadsPosted(1);
    leaveEmbeddingModelLoad('help');
    expect(embeddingModelState().downloading).toBe(true);
    await disposeEmbeddingModel('game');
    await both;
    expect(embeddingModelState()).toEqual(IDLE_EMBEDDING_MODEL);
  });

  it('does not end the load of a switch that goes off and on again at once', async () => {
    device.cached = ALL_FILES;
    await loadEmbeddingModel('game');
    const dispose = disposeEmbeddingModel('game');
    const load = loadEmbeddingModel('game');
    await Promise.all([dispose, load]);
    expect(isEmbeddingModelReady()).toBe(true);
    expect(embeddingModelState().error).toBeNull();
  });
});
