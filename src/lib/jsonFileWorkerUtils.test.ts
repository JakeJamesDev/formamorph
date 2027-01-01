import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RestoreRequest } from './backupRestore';

/** A worker that answers only when a test tells it to, and never after a stop. */
class HeldWorker {
  static all: HeldWorker[] = [];
  stopped = false;
  sent: { op: string; id: string }[] = [];
  private listeners: ((event: { data: unknown }) => void)[] = [];
  constructor() { HeldWorker.all.push(this); }
  addEventListener(type: string, listener: (event: { data: unknown }) => void) { if (type === 'message') this.listeners.push(listener); }
  postMessage(message: { op: string; id: string }) { this.sent.push(message); }
  terminate() { this.stopped = true; }
  answer(result: unknown) {
    if (this.stopped) return;
    for (const { id } of this.sent) this.listeners.forEach((listener) => listener({ data: { type: 'success', id, result } }));
  }
}

beforeEach(() => {
  HeldWorker.all = [];
  vi.resetModules();
  vi.stubGlobal('Worker', HeldWorker);
});
afterEach(() => vi.unstubAllGlobals());

const workerOf = (op: string) => HeldWorker.all.find((worker) => worker.sent.some((message) => message.op === op))!;

describe('a save file', () => {
  it('is written in the worker from the save record', async () => {
    const { serializeSaveBlob } = await import('./jsonFileWorkerUtils');
    const record = { id: 's1' };
    const written = serializeSaveBlob(record);
    const worker = workerOf('serializeSave');
    expect(worker.sent).toMatchObject([{ record }]);
    const file = new Blob(['{}']);
    worker.answer(file);
    await expect(written).resolves.toBe(file);
  });
});

describe('stopping the shared JSON worker', () => {
  it('ends a parse, and leaves a restore to finish', async () => {
    const { parseJsonText, restoreBackupInWorker, terminateWorker } = await import('./jsonFileWorkerUtils');
    const parse = parseJsonText('{}');
    const restore = restoreBackupInWorker({} as RestoreRequest);
    terminateWorker();
    await expect(parse).rejects.toThrow('terminated');
    const counts = { worlds: 2 };
    workerOf('restoreBackup').answer(counts);
    await expect(restore).resolves.toEqual(counts);
  });
});
