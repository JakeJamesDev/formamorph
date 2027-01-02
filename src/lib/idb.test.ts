import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { IDBFactory, forceCloseDatabase } from 'fake-indexeddb';
import { cachedConnection, pruneLeastRecent, promisifyRequest, transactionDone } from './idb';
import { testDbName } from '@/test/testDbName';

const STORES = [{ name: 'rows', keyPath: 'id' }];

// fake-indexeddb types the argument as the class; the function takes a connection.
const browserClose = (db: IDBDatabase) => forceCloseDatabase(db as unknown as Parameters<typeof forceCloseDatabase>[0]);

describe('cachedConnection', () => {
  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('opens once and hands every caller the same connection', async () => {
    const open = vi.spyOn(indexedDB, 'open');
    const connect = cachedConnection(testDbName('conn-db'), 1, STORES);
    const [a, b] = await Promise.all([connect(), connect()]);
    expect(a).toBe(b);
    expect(await connect()).toBe(a);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('retries the open on the next call after a failed open', async () => {
    const real = indexedDB.open.bind(indexedDB);
    const open = vi.spyOn(indexedDB, 'open').mockImplementationOnce(() => {
      const request = {} as IDBOpenDBRequest;
      queueMicrotask(() => {
        Object.defineProperty(request, 'error', { value: new DOMException('blocked', 'AbortError') });
        request.onerror?.(new Event('error'));
      });
      return request;
    });
    open.mockImplementation(real);

    const connect = cachedConnection(testDbName('retry-db'), 1, STORES);
    await expect(connect()).rejects.toThrow('blocked');
    const db = await connect();
    expect(db.name).toBe('retry-db');
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('reopens after the browser closes the connection', async () => {
    const connect = cachedConnection(testDbName('closed-db'), 1, STORES);
    const first = await connect();
    browserClose(first);
    const second = await connect();
    expect(second).not.toBe(first);
    expect(() => second.transaction(['rows'], 'readonly')).not.toThrow();
  });

  it('reopens after a dropped handle, and keeps a newer one', async () => {
    const connect = cachedConnection(testDbName('dropped-db'), 1, STORES);
    const first = await connect();
    first.close();
    connect.drop(first);
    const second = await connect();
    expect(second).not.toBe(first);

    connect.drop(first);
    expect(await connect()).toBe(second);
  });

  it('keeps separate connections for separate helpers', async () => {
    const a = await cachedConnection(testDbName('db-a'), 1, STORES)();
    const b = await cachedConnection(testDbName('db-b'), 1, STORES)();
    expect(a).not.toBe(b);
  });
});

describe('transactionDone', () => {
  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('names the store when an abort carries no error', async () => {
    const db = await cachedConnection(testDbName('abort-db'), 1, STORES)();
    const tx = db.transaction(['rows'], 'readwrite');
    const done = transactionDone(tx);
    tx.abort();
    await expect(done).rejects.toThrow('The write to rows was aborted');
  });

  it('keeps the stack of the code that started the write', async () => {
    const db = await cachedConnection(testDbName('abort-db'), 1, STORES)();
    function startWrite() {
      const tx = db.transaction(['rows'], 'readwrite');
      const done = transactionDone(tx);
      tx.abort();
      return done;
    }
    const error: unknown = await startWrite().catch((e: unknown) => e);
    expect((error as Error).stack).toContain('startWrite');
  });
});

describe('promisifyRequest', () => {
  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('rejects with the browser error’s name and the caller’s stack', async () => {
    const db = await cachedConnection(testDbName('request-db'), 1, STORES)();
    function addTwice() {
      const store = db.transaction(['rows'], 'readwrite').objectStore('rows');
      store.add({ id: 'a' });
      return promisifyRequest(store.add({ id: 'a' }));
    }
    const error: unknown = await addTwice().catch((e: unknown) => e);
    expect(error).toMatchObject({ name: 'ConstraintError' });
    expect((error as Error).stack).toContain('addTwice');
  });
});

describe('pruneLeastRecent', () => {
  interface Row { id: string; usedAt: number }

  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const seed = async (count: number) => {
    const db = await cachedConnection(testDbName('prune-db'), 1, STORES)();
    const tx = db.transaction(['rows'], 'readwrite');
    for (let i = 0; i < count; i += 1) tx.objectStore('rows').put({ id: `r${i}`, usedAt: i } satisfies Row);
    await transactionDone(tx);
    return db;
  };

  const prune = async (db: IDBDatabase, max: number) => {
    const tx = db.transaction(['rows'], 'readwrite');
    pruneLeastRecent<Row>(tx.objectStore('rows'), max, (r) => r.usedAt, (r) => r.id);
    await transactionDone(tx);
  };

  const ids = async (db: IDBDatabase) =>
    (await promisifyRequest<Row[]>(db.transaction(['rows']).objectStore('rows').getAll())).map((r) => r.id).sort();

  it('keeps every entry at the cap', async () => {
    const db = await seed(5);
    await prune(db, 5);
    expect(await ids(db)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
  });

  it('drops the least recent entries over the cap', async () => {
    const db = await seed(6);
    await prune(db, 4);
    expect(await ids(db)).toEqual(['r2', 'r3', 'r4', 'r5']);
  });

  it('does not read the records while at or under the cap', async () => {
    const db = await seed(3);
    const tx = db.transaction(['rows'], 'readwrite');
    const store = tx.objectStore('rows');
    const getAll = vi.spyOn(store, 'getAll');
    pruneLeastRecent<Row>(store, 3, (r) => r.usedAt, (r) => r.id);
    await transactionDone(tx);
    expect(getAll).not.toHaveBeenCalled();
  });
});
