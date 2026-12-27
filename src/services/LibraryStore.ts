import { cachedConnection, getAllReadable, promisifyRequest, transactionDone, withLiveConnection, writeAfterRead, type CachedConnection } from '@/lib/idb';
import { raiseLibraryWrite } from '@/lib/libraryWriteSignal';
import { libraryRevision } from '@/lib/linkedContent';
import { isHiddenCopy } from '@/lib/supporterCopyVisibility';
import type { CommunityLink, LibraryDetails, LibrarySupporterCopyMarker } from '@/types';
import type { DatabaseName } from '@/lib/databaseNames';

/**
 * The wrapper shape every local library record shares: identity and library timestamps around an opaque
 * `data` payload, plus the optional `CommunityLink` fields (`sourceId`/`dirty`/download stamps) so any library
 * type can be published/downloaded. Types that never link to the community simply leave them unset.
 */
export interface StoredRecord<T> extends CommunityLink {
  id: string;
  name: string;
  createdAt?: string;
  lastAccessed?: string;
  data: T;
  libraryDetails?: LibraryDetails;
  /** Local-only: set when the item was saved from a Supporter Copy. Once set it never clears. */
  supporterCopy?: LibrarySupporterCopyMarker;
}

/** A guarded write's record. A name or payload left out keeps the stored one. */
export type GuardedRecord<T> = Omit<StoredRecord<T>, 'name' | 'data'> & Partial<Pick<StoredRecord<T>, 'name' | 'data'>>;

/** What must still be true in the transaction that writes. */
export interface WriteGuard {
  /** The stored record must be at one of these revisions. */
  revisions: readonly string[];
  /** Set when the record may be new: none stored under its id, and no visible one that follows `sourceId`. */
  absent?: { sourceId?: string };
}

/** The grid row of a record this app cannot read: record-level fields only, nothing read from its content. */
export function lockedRecordRow(record: StoredRecord<unknown>, lockedFormat: number) {
  return {
    id: record.id,
    name: record.name,
    author: record.libraryDetails?.author,
    libraryDetails: record.libraryDetails,
    ...(record.supporterCopy ? { supporterCopy: record.supporterCopy } : {}),
    createdAt: record.createdAt,
    lastAccessed: record.lastAccessed,
    sourceId: record.sourceId,
    dirty: record.dirty,
    editedAt: record.editedAt,
    downloadedAt: record.downloadedAt,
    sourceUpdatedAt: record.sourceUpdatedAt,
    sourceAuthorId: record.sourceAuthorId,
    sourceAuthorName: record.sourceAuthorName,
    lockedFormat,
  };
}

/** A selected library record no longer exists by the time its full data is requested. */
export class LibraryRecordNotFoundError extends Error {
  override name = 'LibraryRecordNotFoundError';

  constructor(noun: string) {
    // eslint-disable-next-line i18next/no-literal-string -- a developer error the caller catches by class
    super(`${noun} not found`);
  }
}

/** How one library type specializes the shared store: where it lives, how it reads, and how it validates. */
export interface LibraryStoreOptions<T, M> {
  dbName: DatabaseName;
  storeName: string;
  /**
   * Capitalized display noun for error messages, e.g. `Dictionary`. Lowercased where the message reads
   * that way, so the wording matches what each service raised before.
   */
  noun: string;
  /** Projects a stored record down to the lightweight metadata the library grid renders. */
  toMetadata: (record: StoredRecord<T>) => M;
  /** Rejects a structurally malformed payload. Presence of `data` is already checked separately. */
  isValid?: (data: T) => boolean;
  /** Stamps the payload a store call writes; restore and merge write records without it. */
  stamp?: (data: T) => T;
}

/**
 * Shared local-library persistence over one IndexedDB store: lazy connection, metadata listing, single-record
 * load, sticky-timestamp upsert, and delete. Dictionaries, characters, and models differ only in where they
 * live and how they read, so they supply those via options rather than restating the CRUD.
 *
 * Worlds deliberately don't use this: `WorldStorageService` read-merges its own local-only fields
 * (`sourceId`, `dirty`, and the download stamps) and layers community-server and default-seeding logic on top.
 */
export class LibraryStore<T, M> {
  readonly dbName: DatabaseName;
  readonly storeName: string;
  private readonly connect: CachedConnection;
  private readonly noun: string;
  private readonly lowerNoun: string;
  private readonly toMetadata: (record: StoredRecord<T>) => M;
  private readonly isValid: (data: T) => boolean;
  private readonly stamp: (data: T) => T;

  constructor(options: LibraryStoreOptions<T, M>) {
    this.dbName = options.dbName;
    this.storeName = options.storeName;
    this.noun = options.noun;
    this.lowerNoun = options.noun.toLowerCase();
    this.toMetadata = options.toMetadata;
    this.isValid = options.isValid ?? (() => true);
    this.stamp = options.stamp ?? ((data) => data);
    // eslint-disable-next-line i18next/no-literal-string -- an IndexedDB key path
    this.connect = cachedConnection(this.dbName, 1, [{ name: this.storeName, keyPath: 'id' }]);
    // Warm the connection on construction so the first read isn't waiting on the open; every operation
    // opens it on demand, so this is an optimization rather than a precondition.
    void this.initialize().catch(() => { /* retried by the next operation */ });
  }

  /** Open the IndexedDB connection (idempotent). */
  async initialize() {
    await this.connect();
  }

  /** Open the connection if it is not open. */
  ensureInitialized() {
    return this.initialize();
  }

  /**
   * Run `run` on the open connection, reopening once when the browser closed it.
   *
   * `run` can run twice, so it holds nothing from a first attempt.
   */
  withDb<R>(run: (db: IDBDatabase) => Promise<R>): Promise<R> {
    return withLiveConnection(this.connect, run);
  }

  private withStore<R>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => Promise<R>): Promise<R> {
    return this.withDb((db) => run(db.transaction([this.storeName], mode).objectStore(this.storeName)));
  }

  /**
   * List stored records as grid metadata, projected by `toMetadata`.
   *
   * @param options.includeHidden - Also list copies marked for another account; only the Supporter Copy sync asks
   */
  async getMetadata({ includeHidden = false }: { includeHidden?: boolean } = {}): Promise<M[]> {
    const records = await this.withDb((db) => getAllReadable<StoredRecord<T>>(db, this.storeName));
    return records.filter((record) => includeHidden || !isHiddenCopy(record.supporterCopy)).map((record) => this.toMetadata(record));
  }

  /** How many records are stored, without reading them. */
  async count(): Promise<number> {
    return this.withStore('readonly', (store) => promisifyRequest<number>(store.count()));
  }

  /** Load one record's full payload; rejects if missing or malformed. */
  async getData(id: string): Promise<T> {
    await this.ensureInitialized();
    // eslint-disable-next-line i18next/no-literal-string -- a developer invariant
    if (!id) return Promise.reject(`${this.noun} ID is required`);
    const record = await this.withStore('readonly', (store) => promisifyRequest<StoredRecord<T> | undefined>(store.get(id)));
    if (!record?.data) throw new LibraryRecordNotFoundError(this.noun);
    if (!this.isValid(record.data)) throw new Error(`Invalid ${this.lowerNoun}: malformed data`);
    return record.data;
  }

  /** Upsert by `id`; `createdAt` is sticky (stamped once), `lastAccessed` bumped each store. */
  async store(record: StoredRecord<T>, { seeding = false }: { seeding?: boolean } = {}): Promise<void> {
    await this.ensureInitialized();
    if (!record.name || !record.data || !this.isValid(record.data)) {
      throw new Error(`Invalid ${this.lowerNoun}: missing required fields`);
    }
    await this.withStore('readwrite', (store) => {
      const read = store.get(record.id) as IDBRequest<StoredRecord<T> | undefined>;
      return writeAfterRead(store.transaction, read, (existing) => { store.put(this.merged(record, existing)); });
    });
    // A seeded copy is the bundle's, which no auto backup holds.
    if (!seeding) raiseLibraryWrite();
  }

  /**
   * {@link store}, only while `guard` holds. The check and the write share one transaction.
   *
   * @returns Whether the record was written
   */
  async storeIf(record: GuardedRecord<T>, guard: WriteGuard): Promise<boolean> {
    await this.ensureInitialized();
    const listing = guard.absent?.sourceId;
    const follows = (row: unknown): boolean => {
      const other = row as StoredRecord<T> | undefined;
      return other?.sourceId === listing && other?.id !== record.id && !isHiddenCopy(other?.supporterCopy);
    };
    // Read before the write opens: reading a record whose file is lost would abort a writing transaction.
    const seen = new Set<IDBValidKey>();
    if (listing !== undefined) {
      for (const key of await this.withStore('readonly', (store) => promisifyRequest(store.getAllKeys()))) seen.add(key);
      if ((await this.withDb((db) => getAllReadable(db, this.storeName))).some(follows)) return false;
    }
    const written = await this.withStore('readwrite', async (store) => {
      const done = transactionDone(store.transaction);
      // Awaited below; an earlier throw reports itself instead.
      done.catch(() => {});
      const existing = await promisifyRequest<StoredRecord<T> | undefined>(store.get(record.id));
      let holds = !!guard.absent;
      if (existing) holds = guard.revisions.includes(libraryRevision(existing));
      else if (listing !== undefined) {
        const added = (await promisifyRequest(store.getAllKeys())).filter((key) => !seen.has(key));
        holds = !(await Promise.all(added.map((key) => promisifyRequest<unknown>(store.get(key))))).some(follows);
      }
      if (holds) store.put(this.merged(record, existing));
      await done;
      return holds;
    });
    if (written) raiseLibraryWrite();
    return written;
  }

  /** The record a write stores over `existing`. */
  private merged(record: GuardedRecord<T>, existing: StoredRecord<T> | undefined): StoredRecord<T> {
    const name = record.name ?? existing?.name;
    const data = record.data ? this.stamp(record.data) : existing?.data;
    if (!name || !data || !this.isValid(data)) throw new Error(`Invalid ${this.lowerNoun}: missing required fields`);
    return {
      id: record.id,
      name,
      data,
      libraryDetails: record.libraryDetails ?? existing?.libraryDetails,
      // Read-merged and never cleared, so an editor save or a plain re-save can't unmark the item.
      supporterCopy: existing?.supporterCopy ?? record.supporterCopy,
      createdAt: existing?.createdAt ?? record.createdAt ?? new Date().toISOString(),
      lastAccessed: new Date().toISOString(),
      // Community link (publish/download): read-merged so an editor save that passes only id/name/data
      // keeps it. `??`, not `||`: a download's `dirty: false` must win over an existing `true`.
      sourceId: record.sourceId ?? existing?.sourceId,
      dirty: record.dirty ?? existing?.dirty,
      editedAt: record.editedAt ?? existing?.editedAt,
      downloadedAt: record.downloadedAt ?? existing?.downloadedAt,
      sourceUpdatedAt: record.sourceUpdatedAt ?? existing?.sourceUpdatedAt,
      sourceAuthorId: record.sourceAuthorId ?? existing?.sourceAuthorId,
      sourceAuthorName: record.sourceAuthorName ?? existing?.sourceAuthorName,
    };
  }

  /** Remove a record from the library by `id`. */
  async delete(id: string): Promise<void> {
    await this.ensureInitialized();
    if (!id) throw new Error(`${this.noun} ID is required`);
    await this.withStore('readwrite', (store) => {
      store.delete(id);
      return transactionDone(store.transaction);
    });
    raiseLibraryWrite();
  }
}
