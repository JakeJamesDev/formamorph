// Must load before importing anything that opens IndexedDB.
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
// The worker's own op, run in-process: jsdom and node have no Worker.
vi.mock('@/lib/jsonFileWorkerUtils', async () => {
  const { runJsonFileOp } = await import('@/lib/jsonFileOps');
  return { indexBackupInWorker: (file: Blob) => runJsonFileOp({ op: 'indexBackup', file }) };
});
import { analyzeBackup, applyBackup, readBackupIndex } from '@/lib/backup';
import { LIBRARY_WRITE_CHANNEL, onLibraryWrite, raiseLibraryWrite } from '@/lib/libraryWriteSignal';
import { applyMerge, type CategoryPlan } from '@/lib/profileMerge/engine';

const NO_OVERWRITE = { worlds: false, saves: false, entities: false, dictionaries: false, avatars: false, statTemplates: false, mascots: false };
const entitiesIndex = (entities: { id: string; name: string }[]) =>
  readBackupIndex(new Blob([JSON.stringify({ formamorphBackup: 1, data: { entities } })]));

const heard: (() => void)[] = [];
/** Counts the signals this context hears. */
function listen() {
  const listener = vi.fn();
  heard.push(onLibraryWrite(listener));
  return listener;
}
afterEach(() => { for (const stop of heard.splice(0)) stop(); });

const flush = () => new Promise<void>((resolve) => { setTimeout(resolve, 20); });

describe('the library-write signal', () => {
  it('reaches this context’s listeners and another context over the channel', async () => {
    const listener = listen();
    const other = new BroadcastChannel(LIBRARY_WRITE_CHANNEL);
    const received = vi.fn();
    other.onmessage = received;
    raiseLibraryWrite();
    await flush();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(received).toHaveBeenCalledTimes(1);
    other.close();
  });

  it('is heard here when another context raises it', async () => {
    const listener = listen();
    const other = new BroadcastChannel(LIBRARY_WRITE_CHANNEL);
    other.postMessage(null);
    await flush();
    expect(listener).toHaveBeenCalledTimes(1);
    other.close();
  });
});

describe('a restore', () => {
  it('raises the signal once, when it ends', async () => {
    const listener = listen();
    const index = await entitiesIndex([{ id: 'e1', name: 'A' }, { id: 'e2', name: 'B' }]);
    await applyBackup(index, await analyzeBackup(index, 1), NO_OVERWRITE, async (_, record) => {
      expect(listener).not.toHaveBeenCalled();
      return record;
    });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('raises it too when it fails after writing a record', async () => {
    const listener = listen();
    const index = await entitiesIndex([{ id: 'f1', name: 'A' }, { id: 'f2', name: 'B' }]);
    let reads = 0;
    await expect(applyBackup(index, await analyzeBackup(index, 1), NO_OVERWRITE, async (_, record) => {
      if (++reads === 2) throw new Error('image failed');
      return record;
    })).rejects.toThrow('image failed');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('raises nothing when it fails before writing', async () => {
    const listener = listen();
    const index = await entitiesIndex([{ id: 'g1', name: 'A' }]);
    await expect(applyBackup(index, await analyzeBackup(index, 1), NO_OVERWRITE, async () => {
      throw new Error('image failed');
    })).rejects.toThrow('image failed');
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('a profile merge', () => {
  const plan = (add: number): CategoryPlan => ({
    key: 'dictionaries', label: 'Dictionaries', unit: 'items', stamped: false,
    add: Array.from({ length: add }, (_, i) => ({ id: `d${i}`, label: `D${i}`, size: 1 })),
    replace: [], keep: [],
  });

  it('raises the signal once when it ends', async () => {
    const listener = listen();
    await applyMerge([plan(2)], [{ key: 'dictionaries', copy: async () => {} }]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('raises nothing when it has nothing to copy', async () => {
    const listener = listen();
    await applyMerge([plan(0)], [{ key: 'dictionaries', copy: async () => {} }]);
    expect(listener).not.toHaveBeenCalled();
  });
});
