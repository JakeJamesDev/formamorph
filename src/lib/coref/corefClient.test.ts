import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWorkerClient } from '@/lib/createWorkerClient';
import { createCorefClient, CorefModelLostError, RESOLVE_TIMEOUT_MS, type CorefModelFiles } from './corefClient';

const RUN_MS = 100;
const files = () => ({ config: {}, tokenizer: {}, graphA: new ArrayBuffer(1), graphB: new ArrayBuffer(1) }) as unknown as CorefModelFiles;

/** The coref worker on WebGPU: a run that overlaps another fails, and the worker then answers nothing more. */
class GpuWorker {
  static all: GpuWorker[] = [];
  listener: (event: MessageEvent) => void = () => {};
  onError: (event: { message: string }) => void = () => {};
  model = false;
  commands: string[] = [];
  busy = false;
  hung = false;
  terminated = false;
  constructor() { GpuWorker.all.push(this); }
  addEventListener(type: string, listener: (event: MessageEvent) => void) {
    if (type === 'message') this.listener = listener;
    if (type === 'error') this.onError = listener as unknown as GpuWorker['onError'];
  }
  /** An uncaught error, after which the browser's next worker starts with no model. */
  crash() {
    this.hung = true;
    this.onError({ message: 'Uncaught RuntimeError: memory access out of bounds' });
  }
  terminate() { this.terminated = true; }
  postMessage({ id, cmd, text }: { id: string; cmd: string; text?: string }) {
    this.commands.push(text ?? cmd);
    if (this.hung) return;
    if (this.busy) {
      this.hung = true;
      this.listener({ data: { type: 'error', id, error: { message: 'Session already started' } } } as MessageEvent);
      return;
    }
    this.busy = true;
    setTimeout(() => {
      this.busy = false;
      if (this.hung) return;
      if (cmd === 'load') this.model = true;
      if (cmd === 'resolve' && !this.model) {
        this.listener({ data: { type: 'error', id, error: { message: 'No coref model is loaded' } } } as MessageEvent);
        return;
      }
      this.listener({ data: { type: 'success', id, result: cmd === 'resolve' ? [[[0, text!.length]]] : true } } as MessageEvent);
    }, RUN_MS);
  }
}

function client() {
  return createCorefClient(createWorkerClient(() => new GpuWorker() as unknown as Worker));
}

describe('the coref client', () => {
  beforeEach(() => { vi.useFakeTimers(); GpuWorker.all = []; });
  afterEach(() => vi.useRealTimers());

  it('runs overlapping requests one at a time, in order', async () => {
    const coref = client();
    const all = Promise.all([coref.load(files(), 'webgpu'), coref.resolve('early'), coref.resolve('full turn'), coref.load(files(), 'webgpu'), coref.resolve('next')]);
    await vi.advanceTimersByTimeAsync(5 * RUN_MS);
    expect((await all).filter(Boolean)).toEqual([[[[0, 5]]], [[[0, 9]]], [[[0, 4]]]]);
    expect(GpuWorker.all[0].commands).toEqual(['load', 'early', 'full turn', 'load', 'next']);
  });

  it('drops a waiting read whose turn was dropped, and still runs the next', async () => {
    const coref = client();
    void coref.load(files(), 'webgpu');
    const turn = new AbortController();
    const dropped = expect(coref.resolve('early', turn.signal)).rejects.toMatchObject({ name: 'AbortError' });
    const next = coref.resolve('full turn');
    turn.abort();
    await vi.advanceTimersByTimeAsync(2 * RUN_MS);
    await dropped;
    expect(await next).toEqual([[[0, 9]]]);
    expect(GpuWorker.all[0].commands).toEqual(['load', 'full turn']);
  });

  it('stops a hung worker, reports the model lost until a load, then reads again', async () => {
    const coref = client();
    const loaded = coref.load(files(), 'webgpu');
    await vi.advanceTimersByTimeAsync(RUN_MS);
    await loaded;
    GpuWorker.all[0].hung = true;
    const hung = expect(coref.resolve('one')).rejects.toBeInstanceOf(CorefModelLostError);
    const waiting = expect(coref.resolve('two')).rejects.toBeInstanceOf(CorefModelLostError);
    await vi.advanceTimersByTimeAsync(RESOLVE_TIMEOUT_MS);
    await Promise.all([hung, waiting]);
    expect(GpuWorker.all[0].terminated).toBe(true);

    const again = Promise.all([coref.load(files(), 'webgpu'), coref.resolve('two')]);
    await vi.advanceTimersByTimeAsync(2 * RUN_MS);
    expect((await again)[1]).toEqual([[[0, 3]]]);
    expect(GpuWorker.all).toHaveLength(2);
  });

  it.each(['during a read', 'between two reads'])('reports the model lost after a crash %s until a load, then reads again', async (when) => {
    const coref = client();
    const loaded = coref.load(files(), 'webgpu');
    await vi.advanceTimersByTimeAsync(RUN_MS);
    await loaded;
    expect(coref.isLoaded()).toBe(true);
    if (when === 'between two reads') GpuWorker.all[0].crash();
    const reads = ['one', 'two'].map((text) => expect(coref.resolve(text)).rejects.toBeInstanceOf(CorefModelLostError));
    await vi.advanceTimersByTimeAsync(RUN_MS / 2);
    if (when === 'during a read') GpuWorker.all[0].crash();
    await vi.advanceTimersByTimeAsync(2 * RUN_MS);
    await Promise.all(reads);
    expect(coref.isLoaded()).toBe(false);

    const again = Promise.all([coref.load(files(), 'webgpu'), coref.resolve('two')]);
    await vi.advanceTimersByTimeAsync(2 * RUN_MS);
    expect((await again)[1]).toEqual([[[0, 3]]]);
    expect(GpuWorker.all).toHaveLength(2);
  });

  it('passes on the error of a read that fails while the worker lives, and keeps the model', async () => {
    const coref = client();
    const loaded = coref.load(files(), 'webgpu');
    await vi.advanceTimersByTimeAsync(RUN_MS);
    await loaded;
    GpuWorker.all[0].model = false;
    const read = expect(coref.resolve('one')).rejects.toThrow('No coref model is loaded');
    await vi.advanceTimersByTimeAsync(RUN_MS);
    await read;
    expect(coref.isLoaded()).toBe(true);
  });

  it('stops a hung worker on dispose', async () => {
    const coref = client();
    const loaded = coref.load(files(), 'webgpu');
    await vi.advanceTimersByTimeAsync(RUN_MS);
    await loaded;
    GpuWorker.all[0].hung = true;
    const disposed = expect(coref.dispose()).rejects.toMatchObject({ name: 'WorkerTimeoutError' });
    await vi.advanceTimersByTimeAsync(RESOLVE_TIMEOUT_MS);
    await disposed;
    expect(GpuWorker.all[0].terminated).toBe(true);
  });
});
