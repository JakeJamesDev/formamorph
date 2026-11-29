import { getAllReadable, openDatabase, promisifyRequest, transactionDone, writeAfterRead } from '@/lib/idb';
import { isHiddenCopy } from '@/lib/supporterCopyVisibility';
import type { CommunityLink, LibraryDetails, LibrarySupporterCopyMarker } from '@/types';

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
  constructor(noun: string) {
    super(`${noun} not found`);
    this.name = 'LibraryRecordNotFoundError';
  }
}

/** How one library type specializes the shared store: where it lives, how it reads, and how it validates. */
export interface LibraryStoreOptions<T, M> {
  dbName: string;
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
  readonly dbName: string;
  readonly storeName: string;
  db: IDBDatabase | null = null;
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
    // Warm the connection on construction so the first read isn't waiting on the open; every operation
    // still awaits `ensureInitialized`, so this is an optimization rather than a precondition.
    void this.initialize().catch(() => { /* retried by ensureInitialized */ });
  }

  /** Open the IndexedDB connection (idempotent — no-op once `db` is set). */
  async initialize() {
    if (this.db) return;
    this.db = await openDatabase(this.dbName, 1, [{ name: this.storeName, keyPath: 'id' }]);
  }

  /** Lazily open the DB if not yet connected; awaited at the top of every operation. */
  async ensureInitialized() {
    if (!this.db) await this.initialize();
  }

  private objectStore(mode: IDBTransactionMode): IDBObjectStore {
    return this.db!.transaction([this.storeName], mode).objectStore(this.storeName);
  }

  /**
   * List stored records as grid metadata, projected by `toMetadata`.
   *
   * @param options.includeHidden - Also list copies marked for another account; only the Supporter Copy sync asks
   */
  async getMetadata({ includeHidden = false }: { includeHidden?: boolean } = {}): Promise<M[]> {
    await this.ensureInitialized();
    const records = await getAllReadable<StoredRecord<T>>(this.db!, this.storeName);
    return records.filter((record) => includeHidden || !isHiddenCopy(record.supporterCopy)).map((record) => this.toMetadata(record));
  }

  /** How many records are stored, without reading them. */
  async count(): Promise<number> {
    await this.ensureInitialized();
    return promisifyRequest<number>(this.objectStore('readonly').count());
  }

  /** Load one record's full payload; rejects if missing or malformed. */
  async getData(id: string): Promise<T> {
    await this.ensureInitialized();
    if (!id) return Promise.reject(`${this.noun} ID is required`);
    const record = await promisifyRequest<StoredRecord<T> | undefined>(this.objectStore('readonly').get(id));
    if (!record?.data) throw new LibraryRecordNotFoundError(this.noun);
    if (!this.isValid(record.data)) throw new Error(`Invalid ${this.lowerNoun}: malformed data`);
    return record.data;
  }

  /** Upsert by `id`; `createdAt` is sticky (stamped once), `lastAccessed` bumped each store. */
  async store(record: StoredRecord<T>): Promise<void> {
    await this.ensureInitialized();
    if (!record.name || !record.data || !this.isValid(record.data)) {
      throw new Error(`Invalid ${this.lowerNoun}: missing required fields`);
    }
    const store = this.objectStore('readwrite');
    const read = store.get(record.id) as IDBRequest<StoredRecord<T> | undefined>;
    return writeAfterRead(store.transaction, read, (existing) => {
      store.put({
        id: record.id,
        name: record.name,
        data: this.stamp(record.data),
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
      });
    });
  }

  /** Remove a record from the library by `id`. */
  async delete(id: string): Promise<void> {
    await this.ensureInitialized();
    if (!id) throw new Error(`${this.noun} ID is required`);
    const store = this.objectStore('readwrite');
    store.delete(id);
    await transactionDone(store.transaction);
  }
}
