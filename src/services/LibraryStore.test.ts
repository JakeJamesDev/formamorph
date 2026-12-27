// Must load before constructing a store: the constructor opens IndexedDB.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { LibraryRecordNotFoundError, LibraryStore, type StoredRecord } from './LibraryStore';
import { testDbName } from '@/test/testDbName';
import { failWritesOnQuota } from '@/test/quotaAbort';
import { refuseReads } from '@/test/idbRefusal';
import { forceCloseDatabase } from 'fake-indexeddb';
import { promisifyRequest, transactionDone } from '@/lib/idb';
import { bindCopyViewer } from '@/lib/supporterCopyVisibility';

interface Payload {
  entries?: string[];
  label?: string;
}

interface Meta {
  id: string;
  name: string;
  count: number;
}

/** A store on its own database, so each test's records can't collide with another's. */
let dbSeq = 0;
const makeStore = (isValid?: (data: Payload) => boolean) =>
  new LibraryStore<Payload, Meta>({
    dbName: testDbName(`testDB-${++dbSeq}`),
    storeName: 'things',
    noun: 'Widget',
    isValid,
    toMetadata: (record) => ({ id: record.id, name: record.name, count: record.data?.entries?.length ?? 0 }),
  });

const record = (over: Partial<StoredRecord<Payload>> = {}): StoredRecord<Payload> => ({
  id: 'a1',
  name: 'Alpha',
  data: { entries: ['x'] },
  ...over,
});

/** The stored record with its wrapper, which the metadata projection drops. */
const rawRecord = (store: LibraryStore<Payload, Meta>, id: string) =>
  store.withDb((db) => promisifyRequest<StoredRecord<Payload>>(db.transaction(['things'], 'readonly').objectStore('things').get(id)));

const handleOf = (store: LibraryStore<Payload, Meta>) => store.withDb((db) => Promise.resolve(db));

afterEach(() => {
  vi.useRealTimers();
});

describe('a connection the browser closed', () => {
  it('reopens for the next write after a close event', async () => {
    const store = makeStore();
    await store.store(record({ id: 'a1', name: 'Alpha' }));
    // fake-indexeddb types the argument as the class; the function takes a connection.
    forceCloseDatabase(await handleOf(store) as unknown as Parameters<typeof forceCloseDatabase>[0]);

    await store.store(record({ id: 'b2', name: 'Beta' }));

    expect((await store.getMetadata()).map((meta) => meta.id).sort()).toEqual(['a1', 'b2']);
  });

  it('reopens for a write that meets the closed handle before any close event', async () => {
    const store = makeStore();
    await store.store(record({ id: 'a1', name: 'Alpha' }));
    // A plain close sends no event, as WebKit's handle is between the loss and its queued event.
    (await handleOf(store)).close();

    await store.store(record({ id: 'b2', name: 'Beta' }));

    await expect(store.count()).resolves.toBe(2);
    await expect(store.getData('b2')).resolves.toEqual({ entries: ['x'] });
  });

  it('reopens for a delete and a listing', async () => {
    const store = makeStore();
    await store.store(record({ id: 'a1', name: 'Alpha' }));
    await store.store(record({ id: 'b2', name: 'Beta' }));
    (await handleOf(store)).close();
    await store.delete('a1');
    (await handleOf(store)).close();

    expect((await store.getMetadata()).map((meta) => meta.id)).toEqual(['b2']);
  });
});

describe('an unreadable record', () => {
  it('leaves the other records listed when one file is lost', async () => {
    const store = makeStore();
    await store.store(record({ id: 'a1', name: 'Alpha' }));
    await store.store(record({ id: 'b2', name: 'Beta' }));
    const restore = refuseReads({ things: ['a1'] });

    const listed = await store.getMetadata();

    restore();
    expect(listed.map((meta) => meta.id)).toEqual(['b2']);
  });

  it('leaves the other records listed when one reads back as null', async () => {
    const dbName = testDbName(`testDB-${++dbSeq}`);
    const raw = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      // Out-of-line keys are the one way to store a value that reads back as null.
      request.onupgradeneeded = () => request.result.createObjectStore('things');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = raw.transaction(['things'], 'readwrite');
    tx.objectStore('things').put(null, 'a1');
    tx.objectStore('things').put(record({ id: 'b2', name: 'Beta' }), 'b2');
    await transactionDone(tx);
    raw.close();
    const store = new LibraryStore<Payload, Meta>({
      dbName, storeName: 'things', noun: 'Widget',
      toMetadata: (stored) => ({ id: stored.id, name: stored.name, count: 0 }),
    });

    expect((await store.getMetadata()).map((meta) => meta.id)).toEqual(['b2']);
  });

  it('can be deleted, and the list stays clean', async () => {
    const store = makeStore();
    await store.store(record({ id: 'a1', name: 'Alpha' }));
    await store.store(record({ id: 'b2', name: 'Beta' }));
    const restore = refuseReads({ things: ['a1'] });

    await store.delete('a1');

    restore();
    expect((await store.getMetadata()).map((meta) => meta.id)).toEqual(['b2']);
  });
});

describe('store + getData', () => {
  it('round-trips a record and returns its payload', async () => {
    const store = makeStore();
    await store.store(record());
    await expect(store.getData('a1')).resolves.toEqual({ entries: ['x'] });
  });

  it('rejects a missing id with the noun-specific message', async () => {
    const store = makeStore();
    await expect(store.getData('')).rejects.toBe('Widget ID is required');
  });

  it('rejects an unknown id as not found', async () => {
    const store = makeStore();
    await expect(store.getData('nope')).rejects.toBeInstanceOf(LibraryRecordNotFoundError);
    await expect(store.getData('nope')).rejects.toThrow('Widget not found');
  });

  it('throws when name is absent', async () => {
    const store = makeStore();
    await expect(store.store(record({ name: '' }))).rejects.toThrow('Invalid widget: missing required fields');
  });

  it('throws when data is absent', async () => {
    const store = makeStore();
    await expect(
      store.store(record({ data: undefined as unknown as Payload })),
    ).rejects.toThrow('Invalid widget: missing required fields');
  });
});

describe('isValid', () => {
  it('rejects a structurally invalid payload on store', async () => {
    const store = makeStore((d) => Array.isArray(d.entries));
    await expect(store.store(record({ data: { label: 'no entries' } })))
      .rejects.toThrow('Invalid widget: missing required fields');
  });

  it('reports a stored-but-invalid payload as a resolution failure', async () => {
    const lenient = makeStore();
    await lenient.store(record({ data: { label: 'no entries' } }));
    const strict = new LibraryStore<Payload, Meta>({
      dbName: lenient.dbName,
      storeName: lenient.storeName,
      noun: 'Widget',
      isValid: (d) => Array.isArray(d.entries),
      toMetadata: (r) => ({ id: r.id, name: r.name, count: 0 }),
    });
    await expect(strict.getData('a1')).rejects.toThrow('Invalid widget: malformed data');
  });

  it('defaults to accepting any present payload', async () => {
    const store = makeStore();
    await store.store(record({ data: { label: 'fine' } }));
    await expect(store.getData('a1')).resolves.toEqual({ label: 'fine' });
  });
});

describe('timestamps', () => {
  it('keeps createdAt sticky across re-stores but bumps lastAccessed', async () => {
    // Fake only Date: fake-indexeddb drives its requests off real timers and would deadlock otherwise.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    const store = makeStore();
    await store.store(record());

    vi.setSystemTime(new Date('2026-06-01T00:00:00.000Z'));
    await store.store(record({ name: 'Alpha renamed' }));

    const all = await store.getMetadata();
    expect(all).toHaveLength(1);
    // Read the raw record to assert the stamps the metadata projection drops.
    const raw = await rawRecord(store, 'a1');
    expect(raw.createdAt).toBe('2026-01-01T00:00:00.000Z');
    expect(raw.lastAccessed).toBe('2026-06-01T00:00:00.000Z');
    expect(raw.name).toBe('Alpha renamed');
  });

  it('honors a caller-supplied createdAt on first store only', async () => {
    const store = makeStore();
    await store.store(record({ createdAt: '2020-05-05T00:00:00.000Z' }));
    await store.store(record({ createdAt: '2099-01-01T00:00:00.000Z' }));
    const raw = await rawRecord(store, 'a1');
    expect(raw.createdAt).toBe('2020-05-05T00:00:00.000Z');
  });
});

describe('getMetadata', () => {
  it('projects every record through toMetadata', async () => {
    const store = makeStore();
    await store.store(record({ id: 'a1', name: 'Alpha', data: { entries: ['x', 'y'] } }));
    await store.store(record({ id: 'b2', name: 'Beta', data: { entries: [] } }));
    const meta = await store.getMetadata();
    expect(meta).toEqual(
      expect.arrayContaining([
        { id: 'a1', name: 'Alpha', count: 2 },
        { id: 'b2', name: 'Beta', count: 0 },
      ]),
    );
  });

  it("leaves out another account's Supporter Copy unless hidden ones are asked for", async () => {
    const store = makeStore();
    const marker = (accountId: string) => ({ listingId: 'l1', accountId, revision: 1, sourceWorldId: 'w1' });
    await store.store(record({ id: 'plain', name: 'Plain' }));
    await store.store(record({ id: 'mine', name: 'Mine', supporterCopy: marker('acct-b') }));
    await store.store(record({ id: 'theirs', name: 'Theirs', supporterCopy: marker('acct-a') }));
    bindCopyViewer(() => 'acct-b');
    try {
      expect((await store.getMetadata()).map((m) => m.id).sort()).toEqual(['mine', 'plain']);
      expect((await store.getMetadata({ includeHidden: true })).map((m) => m.id).sort()).toEqual(['mine', 'plain', 'theirs']);
    } finally {
      bindCopyViewer(() => null);
    }
  });

  it('returns an empty list for an empty store', async () => {
    await expect(makeStore().getMetadata()).resolves.toEqual([]);
  });
});

describe('a write on a full disk', () => {
  let restore: (() => void) | null = null;
  afterEach(() => { restore?.(); restore = null; });

  it('rejects with the QuotaExceededError and keeps the stored record', async () => {
    const store = makeStore();
    await store.store(record({ data: { entries: ['before'] } }));
    restore = failWritesOnQuota('things');

    await expect(store.store(record({ data: { entries: ['after'] } })))
      .rejects.toMatchObject({ name: 'QuotaExceededError' });

    await expect(store.getData('a1')).resolves.toEqual({ entries: ['before'] });
  });
});

describe('a guarded write', () => {
  const fresh = { revisions: [], absent: { sourceId: 'L1' } };

  it('stores one of two new records for a listing written at the same time', async () => {
    const store = makeStore();

    const written = await Promise.all(['a1', 'b2'].map((id) => store.storeIf(record({ id, sourceId: 'L1' }), fresh)));

    expect(written.filter(Boolean)).toHaveLength(1);
    expect(await store.count()).toBe(1);
  });

  it('stores a new record that follows no listing, once per id', async () => {
    const store = makeStore();
    await store.store(record({ id: 'other' }));

    expect(await store.storeIf(record(), { revisions: [], absent: {} })).toBe(true);
    expect(await store.storeIf(record(), { revisions: [], absent: {} })).toBe(false);
  });

  it('stores a new record beside one the browser cannot read', async () => {
    const store = makeStore();
    await store.store(record({ id: 'lost' }));
    const restore = refuseReads({ things: ['lost'] });
    try {
      expect(await store.storeIf(record({ id: 'b2', sourceId: 'L1' }), fresh)).toBe(true);
    } finally {
      restore();
    }
    expect((await store.getMetadata()).map((meta) => meta.id).sort()).toEqual(['b2', 'lost']);
  });

  it('counts a visible copy of the listing, and no copy hidden for another account', async () => {
    const store = makeStore();
    await store.store(record({ id: 'theirs', sourceId: 'L1', supporterCopy: { accountId: 'acct-a' } as StoredRecord<Payload>['supporterCopy'] }));
    bindCopyViewer(() => 'acct-b');
    try {
      expect(await store.storeIf(record({ id: 'mine', sourceId: 'L1' }), fresh)).toBe(true);
      expect(await store.storeIf(record({ id: 'second', sourceId: 'L1' }), fresh)).toBe(false);
    } finally {
      bindCopyViewer(() => null);
    }
    expect(await store.count()).toBe(2);
  });

  it('keeps the name and payload a record leaves out', async () => {
    const store = makeStore();
    await store.store(record({ downloadedAt: 'T1' }));

    expect(await store.storeIf({ id: 'a1', dirty: false }, { revisions: ['T1'] })).toBe(true);

    expect(await rawRecord(store, 'a1')).toMatchObject({ name: 'Alpha', data: { entries: ['x'] }, dirty: false });
  });

  it('rejects a full disk and keeps the stored record', async () => {
    const store = makeStore();
    await store.store(record({ downloadedAt: 'T1' }));
    const restore = failWritesOnQuota('things');
    try {
      await expect(store.storeIf(record({ data: { entries: ['after'] } }), { revisions: ['T1'] }))
        .rejects.toMatchObject({ name: 'QuotaExceededError' });
    } finally {
      restore();
    }
    await expect(store.getData('a1')).resolves.toEqual({ entries: ['x'] });
  });
});

describe('delete', () => {
  it('removes a record', async () => {
    const store = makeStore();
    await store.store(record());
    await store.delete('a1');
    await expect(store.getData('a1')).rejects.toBeInstanceOf(LibraryRecordNotFoundError);
  });

  it('requires an id', async () => {
    await expect(makeStore().delete('')).rejects.toThrow('Widget ID is required');
  });
});
