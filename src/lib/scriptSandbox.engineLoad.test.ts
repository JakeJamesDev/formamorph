/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 *
 * A QuickJS engine that fails to load: the run fails as the sandbox failing, and the next run loads it again.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getQuickJS, newQuickJSAsyncWASMModule, newQuickJSWASMModule } from 'quickjs-emscripten';
import { InProcessSandboxWorker, isSandboxFailed, preloadSandbox, runInSandbox, setSandboxWorker, type SandboxEngine } from './scriptSandbox';

// Every loader loads for real until a test makes one fail.
vi.mock('quickjs-emscripten', async (importOriginal) => {
  const actual = await importOriginal<typeof import('quickjs-emscripten')>();
  return {
    ...actual,
    getQuickJS: vi.fn(actual.getQuickJS),
    newQuickJSWASMModule: vi.fn(actual.newQuickJSWASMModule),
    newQuickJSAsyncWASMModule: vi.fn(actual.newQuickJSAsyncWASMModule),
  };
});

const SHARED_SYNC = vi.mocked(getQuickJS);
const FRESH_SYNC = vi.mocked(newQuickJSWASMModule);
const ASYNC = vi.mocked(newQuickJSAsyncWASMModule);
// Each engine's first load, and the load a retry must take (getQuickJS would hand back its kept failure).
const LOADS = { sync: { first: SHARED_SYNC, retry: FRESH_SYNC }, async: { first: ASYNC, retry: ASYNC } };

let workers: number;
let restore: () => void;
// Each test gets a fresh in-process Worker, so no engine is loaded yet.
beforeEach(() => {
  workers = 0;
  restore = setSandboxWorker(() => {
    workers += 1;
    return new InProcessSandboxWorker() as unknown as Worker;
  });
  [SHARED_SYNC, FRESH_SYNC, ASYNC].forEach((loader) => loader.mockClear());
});
afterEach(() => { restore(); });

describe('an engine that fails to load', () => {
  it.each<SandboxEngine>(['sync', 'async'])('fails a %s run as the sandbox failing, and the next run loads it again', async (engine) => {
    const { first, retry } = LOADS[engine];
    first.mockRejectedValueOnce(new Error('chunk fetch failed'));
    const failed = await runInSandbox({ program: '1 + 1', engine }).catch((error: unknown) => error);
    expect(isSandboxFailed(failed)).toBe(true);
    expect(failed).toMatchObject({ message: 'chunk fetch failed' });

    retry.mockClear();
    const result = await runInSandbox({ program: '1 + 1', engine });
    expect(result.completion).toEqual({ ok: true, value: { type: 'number', number: 2 } });
    expect(retry).toHaveBeenCalledTimes(1);
    expect(workers).toBe(1);
  });

  it('fails every run that waits on the failed load', async () => {
    SHARED_SYNC.mockRejectedValueOnce(new Error('chunk fetch failed'));
    const runs = await Promise.allSettled([runInSandbox({ program: '1' }), runInSandbox({ program: '2' })]);
    expect(runs.map((run) => run.status === 'rejected' && isSandboxFailed(run.reason))).toEqual([true, true]);
    expect(SHARED_SYNC).toHaveBeenCalledTimes(1);
    expect(FRESH_SYNC).not.toHaveBeenCalled();
  });

  it('keeps a run on the other engine going while one engine fails to load', async () => {
    ASYNC.mockRejectedValueOnce(new Error('chunk fetch failed'));
    const [failed, ran] = await Promise.allSettled([runInSandbox({ program: '1', engine: 'async' }), runInSandbox({ program: '2' })]);
    expect(failed.status === 'rejected' && isSandboxFailed(failed.reason)).toBe(true);
    expect(ran).toEqual({ status: 'fulfilled', value: expect.objectContaining({ completion: { ok: true, value: { type: 'number', number: 2 } } }) });
    expect(workers).toBe(1);
  });

  it('loads again at the first run after a preload that failed', async () => {
    ASYNC.mockRejectedValueOnce(new Error('chunk fetch failed'));
    await preloadSandbox(true);
    const result = await runInSandbox({ program: '3', engine: 'async' });
    expect(result.completion).toEqual({ ok: true, value: { type: 'number', number: 3 } });
    expect(ASYNC).toHaveBeenCalledTimes(2);
  });
});
