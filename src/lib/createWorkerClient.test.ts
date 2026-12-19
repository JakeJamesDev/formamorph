import { describe, it, expect, vi, afterEach } from 'vitest';
import { createWorkerClient, WorkerFailedError, WorkerMessageError, WorkerTimeoutError } from './createWorkerClient';

// Minimal Worker stub: captures the posted payload and lets a test emit a matching reply.
class FakeWorker {
  listeners: Record<string, ((e: MessageEvent) => void)[]> = {};
  lastMessage: Record<string, unknown> | null = null;
  lastTransfer: Transferable[] | undefined;
  terminated = false;
  addEventListener(type: string, cb: (e: MessageEvent) => void) {
    (this.listeners[type] ||= []).push(cb);
  }
  postMessage(msg: Record<string, unknown>, transfer?: Transferable[]) {
    this.lastMessage = msg;
    this.lastTransfer = transfer;
  }
  terminate() { this.terminated = true; }
  emit(data: unknown) {
    (this.listeners['message'] || []).forEach((cb) => cb({ data } as MessageEvent));
  }
  /** Fire a non-`message` event (`error` / `messageerror`), which carries no request id. */
  emitEvent(type: string, event: unknown = {}) {
    (this.listeners[type] || []).forEach((cb) => cb(event as MessageEvent));
  }
}

describe('createWorkerClient', () => {
  it('resolves a request when the worker replies with success', async () => {
    let worker: FakeWorker | null = null;
    const client = createWorkerClient(() => (worker = new FakeWorker()) as unknown as Worker);
    const pending = client.run({ foo: 1 });
    worker!.emit({ type: 'success', id: worker!.lastMessage!.id, result: 42 });
    await expect(pending).resolves.toBe(42);
  });

  it("rejects with the worker error's name and message", async () => {
    let worker: FakeWorker | null = null;
    const client = createWorkerClient(() => (worker = new FakeWorker()) as unknown as Worker);
    const pending = client.run({ foo: 1 });
    worker!.emit({ type: 'error', id: worker!.lastMessage!.id, error: { name: 'SyntaxError', message: 'Bad JSON' } });
    await expect(pending).rejects.toMatchObject({ name: 'SyntaxError', message: 'Bad JSON' });
  });

  it('passes progress messages to their request and still resolves after them', async () => {
    let worker: FakeWorker | null = null;
    const client = createWorkerClient(() => (worker = new FakeWorker()) as unknown as Worker);
    const seen: unknown[] = [];
    const pending = client.run({ foo: 1 }, (p) => seen.push(p));
    const id = worker!.lastMessage!.id;
    worker!.emit({ type: 'progress', id, progress: 1 });
    worker!.emit({ type: 'progress', id, progress: 2 });
    worker!.emit({ type: 'success', id, result: 'done' });
    await expect(pending).resolves.toBe('done');
    expect(seen).toEqual([1, 2]);
  });

  it('moves the buffers a request names instead of copying them', () => {
    let worker: FakeWorker | null = null;
    const client = createWorkerClient(() => (worker = new FakeWorker()) as unknown as Worker);
    const bytes = new ArrayBuffer(8);
    void client.run({ bytes }, undefined, [bytes]);
    expect(worker!.lastTransfer).toEqual([bytes]);
    expect(worker!.lastTransfer![0]).toBe(bytes);
  });

  it('rejects pending requests when terminated before a response', async () => {
    const client = createWorkerClient(() => new FakeWorker() as unknown as Worker);
    const pending = client.run({ foo: 1 });
    client.terminate();
    await expect(pending).rejects.toThrow('Worker terminated before response');
  });

  it('rejects a request the worker errors on instead of hanging forever', async () => {
    let worker: FakeWorker | null = null;
    const client = createWorkerClient(() => (worker = new FakeWorker()) as unknown as Worker);
    const pending = client.run({ foo: 1 });

    // A worker whose script fails to load never posts a `message` — only `error`.
    worker!.emitEvent('error', { message: 'Script load failed' });

    await expect(pending).rejects.toThrow('Script load failed');
  });

  it('discards a failed worker so the next request builds a fresh one', async () => {
    const built: FakeWorker[] = [];
    const client = createWorkerClient(() => {
      const w = new FakeWorker();
      built.push(w);
      return w as unknown as Worker;
    });

    const first = client.run({ foo: 1 });
    built[0].emitEvent('error', { message: 'Script load failed' });
    await expect(first).rejects.toThrow('Script load failed');
    expect(built[0].terminated).toBe(true);

    // Caching the dead worker would hang every later call; a fresh one can succeed once the cause clears.
    const second = client.run({ foo: 2 });
    expect(built).toHaveLength(2);
    built[1].emit({ type: 'success', id: built[1].lastMessage!.id, result: 'ok' });
    await expect(second).resolves.toBe('ok');
  });

  it('rejects every in-flight request on a single worker error', async () => {
    let worker: FakeWorker | null = null;
    const client = createWorkerClient(() => (worker = new FakeWorker()) as unknown as Worker);
    const a = client.run({ foo: 1 });
    const b = client.run({ foo: 2 });

    worker!.emitEvent('error', {});

    await expect(a).rejects.toThrow('Worker failed to load'); // falls back when the event has no message
    await expect(b).rejects.toThrow('Worker failed to load');
  });

  it('marks a worker error as the worker failing, and a reply error as not', async () => {
    let worker: FakeWorker | null = null;
    const client = createWorkerClient(() => (worker = new FakeWorker()) as unknown as Worker);
    const replied = client.run({ foo: 1 });
    worker!.emit({ type: 'error', id: worker!.lastMessage!.id, error: { message: 'bad input' } });
    await expect(replied).rejects.not.toBeInstanceOf(WorkerFailedError);
    const crashed = client.run({ foo: 2 });
    worker!.emitEvent('error', { message: 'crashed' });
    await expect(crashed).rejects.toBeInstanceOf(WorkerFailedError);
  });

  it('rejects as the worker failing when the worker cannot be built', async () => {
    const client = createWorkerClient(() => { throw new Error('no workers here'); });
    await expect(client.run({ foo: 1 })).rejects.toEqual(new WorkerFailedError('no workers here'));
  });

  it('sends a message that awaits no reply', () => {
    let worker: FakeWorker | null = null;
    const client = createWorkerClient(() => (worker = new FakeWorker()) as unknown as Worker);
    client.send({ kind: 'answer', call: 1 });
    expect(worker!.lastMessage).toEqual({ kind: 'answer', call: 1 });
  });

  it('keeps the worker after a messageerror, which leaves it healthy', async () => {
    const built: FakeWorker[] = [];
    const client = createWorkerClient(() => {
      const w = new FakeWorker();
      built.push(w);
      return w as unknown as Worker;
    });

    const pending = client.run({ foo: 1 });
    built[0].emitEvent('messageerror');
    await expect(pending).rejects.toThrow('could not be deserialized');
    await expect(pending).rejects.toBeInstanceOf(WorkerMessageError);
    expect(built[0].terminated).toBe(false);

    client.run({ foo: 2 });
    expect(built).toHaveLength(1); // same instance reused
  });

  it('stops the worker after a messageerror when the client asks to, and builds a fresh one next call', async () => {
    const built: FakeWorker[] = [];
    const client = createWorkerClient(() => {
      const w = new FakeWorker();
      built.push(w);
      return w as unknown as Worker;
    }, { dropOnMessageError: true });

    const pending = client.run({ foo: 1 });
    built[0].emitEvent('messageerror');
    await expect(pending).rejects.toBeInstanceOf(WorkerMessageError);
    expect(built[0].terminated).toBe(true);

    void client.run({ foo: 2 });
    expect(built).toHaveLength(2);
  });
});

describe('createWorkerClient timeout', () => {
  afterEach(() => { vi.useRealTimers(); });

  const builder = () => {
    const built: FakeWorker[] = [];
    const client = createWorkerClient(() => {
      const w = new FakeWorker();
      built.push(w);
      return w as unknown as Worker;
    });
    return { built, client };
  };

  it('rejects with a timeout error after silence, terminates the worker, and builds a new one next call', async () => {
    vi.useFakeTimers();
    const { built, client } = builder();
    const pending = client.run({ foo: 1 }, undefined, [], { timeoutMs: 1000 });
    const caught = pending.catch((error: unknown) => error);
    vi.advanceTimersByTime(999);
    expect(built[0].terminated).toBe(false);
    vi.advanceTimersByTime(1);
    const error = await caught;
    expect(error).toBeInstanceOf(WorkerTimeoutError);
    expect((error as WorkerTimeoutError).lastProgress).toBeUndefined();
    expect(built[0].terminated).toBe(true);

    const next = client.run({ foo: 2 });
    expect(built).toHaveLength(2);
    built[1].emit({ type: 'success', id: built[1].lastMessage!.id, result: 'ok' });
    await expect(next).resolves.toBe('ok');
  });

  it('restarts the wait on each progress message and carries the last progress value', async () => {
    vi.useFakeTimers();
    const { built, client } = builder();
    const pending = client.run({ foo: 1 }, undefined, [], { timeoutMs: 1000 });
    const caught = pending.catch((error: unknown) => error);
    const id = built[0].lastMessage!.id;
    vi.advanceTimersByTime(900);
    built[0].emit({ type: 'progress', id, progress: 'rule:a' });
    vi.advanceTimersByTime(900);
    built[0].emit({ type: 'progress', id, progress: 'rule:b' });
    vi.advanceTimersByTime(900);
    expect(built[0].terminated).toBe(false);
    vi.advanceTimersByTime(100);
    const error = await caught;
    expect(error).toBeInstanceOf(WorkerTimeoutError);
    expect((error as WorkerTimeoutError).lastProgress).toBe('rule:b');
    expect(built[0].terminated).toBe(true);
  });

  it('rejects every pending request when one times out', async () => {
    vi.useFakeTimers();
    const { client } = builder();
    const timed = client.run({ foo: 1 }, undefined, [], { timeoutMs: 1000 }).catch((error: unknown) => error);
    const other = client.run({ foo: 2 }).catch((error: unknown) => error);
    vi.advanceTimersByTime(1000);
    expect(await timed).toBeInstanceOf(WorkerTimeoutError);
    expect(await other).toBeInstanceOf(WorkerTimeoutError);
  });

  it('stops the wait once the request settles', async () => {
    vi.useFakeTimers();
    const { built, client } = builder();
    const pending = client.run({ foo: 1 }, undefined, [], { timeoutMs: 1000 });
    built[0].emit({ type: 'success', id: built[0].lastMessage!.id, result: 42 });
    await expect(pending).resolves.toBe(42);
    vi.advanceTimersByTime(5000);
    expect(built[0].terminated).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('never times out a call without the option', async () => {
    vi.useFakeTimers();
    const { built, client } = builder();
    let settled = false;
    const pending = client.run({ foo: 1 }).finally(() => { settled = true; });
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(60 * 60 * 1000);
    await Promise.resolve();
    expect(settled).toBe(false);
    expect(built[0].terminated).toBe(false);
    built[0].emit({ type: 'success', id: built[0].lastMessage!.id, result: 'late' });
    await expect(pending).resolves.toBe('late');
  });
});
