/**
 * Tiny shared helpers over the callback-based IndexedDB API: open a database (creating any missing
 * object stores), cache a connection, prune by recency, and settle requests and transactions as promises.
 */
import type { DatabaseName } from './databaseNames';
import { atCaller } from './callerStack';
import { noteDataLoss } from './storageDataLoss';

export interface StoreSpec {
  name: string;
  keyPath: string;
}

/**
 * Open `name` (at `version`, or versionless when `version` is undefined — used by the legacy save
 * DB), creating any missing stores in `onupgradeneeded`. Rejects with the open request's error.
 */
export function openDatabase(
  name: DatabaseName,
  version: number | undefined,
  stores: StoreSpec[],
): Promise<IDBDatabase> {
  const origin = new Error();
  return new Promise((resolve, reject) => {
    const request = version === undefined ? indexedDB.open(name) : indexedDB.open(name, version);
    request.onupgradeneeded = (event) => {
      noteDataLoss(name, event);
      const db = request.result;
      for (const store of stores) {
        if (!db.objectStoreNames.contains(store.name)) {
          db.createObjectStore(store.name, { keyPath: store.keyPath });
        }
      }
    };
    request.onsuccess = () => resolve(request.result);
    // eslint-disable-next-line i18next/no-literal-string -- developer fallback for a browser error with no message; runs in the JSON file worker (ruling B)
    request.onerror = () => reject(atCaller(origin, request.error, `Could not open ${name}`));
  });
}

/**
 * One shared connection to a database, opened on first use. A failed open or a browser-closed connection
 * clears the cache, so the next call reopens instead of replaying a dead handle.
 */
export function cachedConnection(
  name: DatabaseName,
  version: number | undefined,
  stores: StoreSpec[],
): CachedConnection {
  let connection: Promise<IDBDatabase> | null = null;
  let live: IDBDatabase | null = null;
  const connect = () => {
    if (!connection) {
      const opening = openDatabase(name, version, stores);
      connection = opening;
      const drop = () => { if (connection === opening) connection = null; };
      opening.then((db) => {
        if (connection === opening) live = db;
        db.addEventListener('close', drop);
      }, drop);
    }
    return connection;
  };
  connect.drop = (dead: IDBDatabase) => {
    if (live !== dead) return;
    live = null;
    connection = null;
  };
  return connect;
}

/** A cached connection, with a way to discard a handle the browser closed without a `close` event. */
export interface CachedConnection {
  (): Promise<IDBDatabase>;
  /** Forgets `dead` when it is still the cached handle; a newer handle stays. */
  drop: (dead: IDBDatabase) => void;
}

/** `transaction()` throws this on a handle that is closed or closing. */
const isClosedConnection = (error: unknown) => (error as { name?: unknown } | null)?.name === 'InvalidStateError';

/**
 * Run `run` on the cached connection; when the handle turns out closed, reopen and run it once more.
 *
 * WebKit marks a lost connection closed before its `close` event is dispatched, so the cache can still hold it.
 */
export async function withLiveConnection<T>(connect: CachedConnection, run: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await connect();
  try {
    return await run(db);
  } catch (error) {
    if (!isClosedConnection(error)) throw error;
    connect.drop(db);
    return run(await connect());
  }
}

/**
 * Queue deletes for the least recently used records of `store` beyond `maxEntries`, inside its transaction.
 * A `count()` gates the work, so the common under-cap case never loads a record.
 *
 * @param order - A record's recency stamp; the highest is the most recent
 * @param keyOf - A record's primary key
 */
export function pruneLeastRecent<R>(
  store: IDBObjectStore,
  maxEntries: number,
  order: (record: R) => number,
  keyOf: (record: R) => IDBValidKey,
): void {
  const count = store.count();
  count.onsuccess = () => {
    if (count.result <= maxEntries) return;
    const all = store.getAll() as IDBRequest<R[]>;
    all.onsuccess = () => {
      all.result
        .sort((a, b) => order(b) - order(a))
        .slice(maxEntries)
        .forEach((record) => store.delete(keyOf(record)));
    };
  };
}

/** Resolve with a request's `result` on success; reject with its `error` on failure. */
export function promisifyRequest<T>(request: IDBRequest<T>): Promise<T> {
  const origin = new Error();
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    // eslint-disable-next-line i18next/no-literal-string -- developer fallback for a browser error with no message; runs in the JSON file worker (ruling B)
    request.onerror = () => reject(atCaller(origin, request.error, 'The request failed'));
  });
}

/** A stored value the browser can't deserialize comes out null. */
export const isReadable = (value: unknown): value is object => !!value && typeof value === 'object';

/** Settle a read with its value, or null when the browser refuses it. The transaction stays alive. */
export function readOrNull<T>(request: IDBRequest<T>): Promise<T | null> {
  return new Promise((resolve) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = (event) => {
      event.preventDefault();
      event.stopPropagation();
      resolve(null);
    };
  });
}

/**
 * One value by key: undefined when it is gone, null when the browser can't read it.
 *
 * A failed read counts as an unreadable value only once the store still answers for its key and a second read
 * fails too. A lost connection or a broken store rejects instead.
 */
export async function getReadable(db: IDBDatabase, storeName: string, key: IDBValidKey): Promise<unknown> {
  const store = () => db.transaction([storeName], 'readonly').objectStore(storeName);
  try {
    return await promisifyRequest<unknown>(store().get(key));
  } catch {
    const again = store();
    if ((await promisifyRequest(again.getKey(key))) === undefined) return undefined;
    return readOrNull<unknown>(again.get(key));
  }
}

/**
 * Every value in a store that reads back.
 *
 * A record whose file is lost fails `getAll` for the whole store, so that case reads one key at a time.
 */
export async function getAllReadable<T extends object>(db: IDBDatabase, storeName: string): Promise<T[]> {
  const store = () => db.transaction([storeName], 'readonly').objectStore(storeName);
  let rows: unknown[];
  try {
    rows = await promisifyRequest<unknown[]>(store().getAll());
  } catch {
    const keyed = store();
    const keys = await promisifyRequest(keyed.getAllKeys());
    rows = await Promise.all(keys.map((key) => readOrNull<unknown>(keyed.get(key))));
  }
  return rows.filter(isReadable) as T[];
}

/** How many of `keys` the browser can't read. A key that is gone doesn't count. */
export async function countUnreadable(db: IDBDatabase, storeName: string, keys: string[]): Promise<number> {
  const values = await Promise.all(keys.map((key) => getReadable(db, storeName, key)));
  return values.filter((value) => value === null).length;
}

/**
 * Resolve when `transaction` commits; reject with its error when it fails or aborts.
 *
 * A write is done only at commit: a full disk aborts the transaction after every request in it succeeded.
 */
export function transactionDone(transaction: IDBTransaction): Promise<void> {
  const origin = new Error();
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    // A failed request's error reaches the transaction before the abort sets `transaction.error`.
    const fail = (event: Event) => reject(atCaller(
      origin,
      (event.target as IDBRequest | IDBTransaction | null)?.error ?? transaction.error,
      // eslint-disable-next-line i18next/no-literal-string -- developer fallback for a browser error with no message; runs in the JSON file worker (ruling B)
      `The write to ${Array.from(transaction.objectStoreNames).join(', ')} was aborted`,
    ));
    transaction.onerror = fail;
    transaction.onabort = fail;
  });
}

/**
 * Read with `read`, then write from its result in the same transaction; resolve when that commits.
 *
 * Settles on every path: a write that throws aborts the transaction and rejects with what it threw, and a
 * write that writes nothing resolves when the transaction completes.
 *
 * @param transaction - The read-write transaction `read` runs in
 * @param read - The request whose result the write needs
 * @param write - Queues the writes; may throw to refuse
 */
export function writeAfterRead<T>(
  transaction: IDBTransaction, read: IDBRequest<T>, write: (result: T) => void,
): Promise<void> {
  const done = transactionDone(transaction);
  let thrown: { error: unknown } | null = null;
  read.onsuccess = () => {
    try {
      write(read.result);
    } catch (error) {
      thrown = { error };
      transaction.abort();
    }
  };
  return done.catch((error: unknown) => { throw thrown ? thrown.error : error; });
}

/**
 * Empty one object store.
 *
 * A transaction rather than a database delete: a delete is blocked by any connection still open, and
 * anything holding one — a card mid-render, another tab — would leave the caller's purge silently undone.
 */
export async function clearStore(db: IDBDatabase, store: string): Promise<void> {
  await promisifyRequest(db.transaction([store], 'readwrite').objectStore(store).clear());
}
