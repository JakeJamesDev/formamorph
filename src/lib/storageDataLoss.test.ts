import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasDataLoss, noteDataLoss, resetDataLoss, subscribeDataLoss } from './storageDataLoss';
import { cachedConnection } from './idb';
import { testDbName } from '@/test/testDbName';
import { WORLD_LIBRARY_DB, openWorldLibrary } from './worldLibrary';
import { clearOnNextOpen } from '@/test/idbDataLoss';

const upgrade = (fields: Record<string, string>) => Object.assign(new Event('upgradeneeded'), fields);

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.spyOn(console, 'error').mockImplementation(() => {});
  resetDataLoss();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('noteDataLoss', () => {
  it('ignores an open that lost nothing', () => {
    noteDataLoss('db', upgrade({ dataLoss: 'none' }));
    noteDataLoss('db', new Event('upgradeneeded'));
    expect(hasDataLoss()).toBe(false);
  });

  it('records a total loss and tells each listener once', () => {
    const listener = vi.fn();
    subscribeDataLoss(listener);
    noteDataLoss('a', upgrade({ dataLoss: 'total', dataLossMessage: 'Corrupt store' }));
    noteDataLoss('b', upgrade({ dataLoss: 'total' }));
    expect(hasDataLoss()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith('IndexedDB cleared a at open:', 'Corrupt store');
  });
});

describe('database opens', () => {
  it('a shared connection reports a cleared store', async () => {
    clearOnNextOpen('cache-db');
    const db = await cachedConnection(testDbName('cache-db'), 1, [{ name: 'rows', keyPath: 'id' }])();
    expect(db.objectStoreNames.contains('rows')).toBe(true);
    expect(hasDataLoss()).toBe(true);
  });

  it('the world library reports a cleared store', async () => {
    clearOnNextOpen(WORLD_LIBRARY_DB);
    const db = await openWorldLibrary();
    db.close();
    expect(hasDataLoss()).toBe(true);
  });

  it('a normal first open reports nothing', async () => {
    (await openWorldLibrary()).close();
    await cachedConnection(testDbName('cache-db'), 1, [{ name: 'rows', keyPath: 'id' }])();
    expect(hasDataLoss()).toBe(false);
  });
});
