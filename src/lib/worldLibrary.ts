/**
 * The world library's IndexedDB schema: one store of whole world records, and one of the list fields
 * derived from each. Free of the DOM, so the JSON file worker writes it during a backup restore.
 *
 * Every write goes through {@link putWorldRecord} or {@link deleteWorldRecord} inside one transaction over
 * both stores, so a list read never sees a world without its metadata, or the reverse.
 */
import type { ContentLink, MediaList, MediaRef, SupporterCopyMarker, WorldMetadata } from '@/types';
import { coverData } from './mediaImages';
import { describePlaceholders } from './placeholders';
import { allPlaceholders, type PlaceholderHomesWorld } from './placeholderHomes';
import { migrateCarriedPlaceholders } from './version';
import { atCaller } from './callerStack';
import { getAllReadable, isReadable, promisifyRequest, readOrNull, transactionDone } from './idb';
import { announceWorldSaved } from './worldChangeSignal';
import { noteDataLoss } from './storageDataLoss';
import { READABLE_FORMATS, gateContent } from './contentFormat';
import { PLAYER_STORES } from '../../electron/playerStores.cjs';

export const WORLD_LIBRARY_DB = PLAYER_STORES.worlds.db;
/** Version 3 derives every metadata row again, through the format gate. */
export const WORLD_LIBRARY_VERSION = 3;
export const WORLD_STORE = PLAYER_STORES.worlds.store;
export const WORLD_META_STORE = 'worldMeta';

/** One library copy held inside a world, as the linked-content surfaces list it. */
export interface LinkedCopy {
  itemId: string;
  itemName: string;
  kind: 'entity' | 'dictionary';
  link: ContentLink;
}

/** The metadata store's record: the list fields, plus what launch seeding and link lookups read. */
export interface WorldMetaRecord extends WorldMetadata {
  sourceHash?: string;
  /** Every copy in the world that follows a library item. */
  linkedCopies: LinkedCopy[];
}

/** The loose stored-record shape this module reads; inner world content stays untyped. */
interface StoredWorldShape {
  id: string;
  name?: string;
  description?: string;
  author?: string;
  thumbnail?: string;
  sourceId?: string;
  dirty?: boolean;
  editedAt?: string;
  downloadedAt?: string;
  sourceUpdatedAt?: string;
  sourceAuthorId?: string;
  sourceHash?: string;
  supporterCopy?: SupporterCopyMarker;
  createdAt?: string;
  lastAccessed?: string;
  data?: object;
}

/** The parts of a world's content its metadata reads. */
interface ContentShape {
  worldOverview?: { thumbnail?: string | MediaRef | null; mediaList?: MediaList; tags?: string[] } | null;
  placeholders?: unknown;
  entities?: unknown;
  dictionaries?: unknown;
}

const contentOf = (record: StoredWorldShape): ContentShape => (record.data ?? {}) as ContentShape;

type CopyShape = { id?: string; name?: string; link?: ContentLink };

function copiesOf(items: unknown, kind: LinkedCopy['kind']): LinkedCopy[] {
  if (!Array.isArray(items)) return [];
  return (items as CopyShape[])
    .filter((item) => item?.link?.libraryId)
    .map((item) => ({ itemId: item.id ?? '', itemName: item.name ?? '', kind, link: item.link as ContentLink }));
}

/** The blurb a library card draws: chips rendered display-only against the world's own defs. */
function describeBlurb(record: StoredWorldShape): string {
  const text = record.description ?? '';
  try {
    // Stored records never pass through `migrateWorld`, so their defs take the value-record conversion here.
    const content = (record.data ?? {}) as PlaceholderHomesWorld;
    const data = { ...content, placeholders: migrateCarriedPlaceholders(content.placeholders) };
    return describePlaceholders(text, allPlaceholders(data));
  } catch {
    // A malformed def must not abort the transaction it runs in.
    return text;
  }
}

/** The record-level fields a row keeps whether or not its content can be read. */
function recordFields(record: StoredWorldShape) {
  return {
    id: record.id,
    name: record.name ?? '',
    author: record.author || '',
    sourceId: record.sourceId,
    dirty: record.dirty,
    editedAt: record.editedAt,
    downloadedAt: record.downloadedAt,
    sourceUpdatedAt: record.sourceUpdatedAt,
    sourceAuthorId: record.sourceAuthorId,
    sourceHash: record.sourceHash,
    ...(record.supporterCopy ? { supporterCopy: record.supporterCopy } : {}),
    createdAt: record.createdAt,
    lastAccessed: record.lastAccessed,
  };
}

/**
 * Derive a stored world's metadata record. Content this app cannot read gives a locked row: the record's
 * own fields, with nothing read from the content.
 *
 * @param record - The whole stored world record
 */
export function worldMetaOf(record: StoredWorldShape): WorldMetaRecord {
  const verdict = gateContent('world', record.data ?? {});
  if (!verdict.readable) {
    return { ...recordFields(record), description: '', thumbnail: '', tags: [], linkedCopies: [], lockedFormat: verdict.format };
  }
  const content = contentOf(record);
  const overview = content.worldOverview ?? undefined;
  const stored = typeof record.thumbnail === 'string' ? record.thumbnail : '';
  return {
    ...recordFields(record),
    description: describeBlurb(record),
    // A remote thumbnail can't render offline and is blocked cross-origin, so the embedded one wins over a URL.
    thumbnail: (stored && !/^https?:\/\//i.test(stored))
      ? stored
      : (coverData(overview ? { thumbnail: overview.thumbnail ?? null, mediaList: overview.mediaList } : undefined) || stored),
    tags: overview?.tags || [],
    linkedCopies: [
      ...copiesOf(content.entities, 'entity'),
      ...copiesOf(content.dictionaries, 'dictionary'),
    ],
  };
}

/** Whether a world stored under a bundled id holds the player's content: their edits, or a community download.
 *  Seeding and publishing never stamp `downloadedAt`. */
export const holdsPlayerContent = (world: { dirty?: boolean; downloadedAt?: string }): boolean =>
  !!world.dirty || !!world.downloadedAt;

/** Whether a stored world is a bundled default that nobody has edited or replaced with a download. */
export const isUneditedDefault = (meta: Pick<WorldMetaRecord, 'sourceHash' | 'dirty' | 'downloadedAt'> | undefined): boolean =>
  meta?.sourceHash !== undefined && !holdsPlayerContent(meta);

/** The list fields alone, as the menu and pickers take them. */
export function listFieldsOf(meta: WorldMetaRecord): WorldMetadata {
  const { sourceHash: _hash, linkedCopies: _copies, ...fields } = meta;
  // A stored row can hold a cover link instead of image data; the card then shows its placeholder.
  return typeof fields.thumbnail === 'string' ? fields : { ...fields, thumbnail: '' };
}

/**
 * Open the library at the current version, creating or upgrading its stores.
 *
 * The upgrade reads no worlds: a refused read aborts it, so a new metadata store is filled after the open.
 * The connection closes itself when another connection asks for a newer version, so this tab never
 * blocks that upgrade.
 *
 * @param onBlocked - Called when an open connection at an older version holds the upgrade back
 */
export function openWorldLibrary(onBlocked?: () => void): Promise<IDBDatabase> {
  const origin = new Error();
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(WORLD_LIBRARY_DB, WORLD_LIBRARY_VERSION);
    let metaCreated = false;
    let rederive = false;
    request.onupgradeneeded = (event) => {
      noteDataLoss(WORLD_LIBRARY_DB, event);
      const db = request.result;
      // eslint-disable-next-line i18next/no-literal-string -- IndexedDB key path
      if (!db.objectStoreNames.contains(WORLD_STORE)) db.createObjectStore(WORLD_STORE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(WORLD_META_STORE)) {
        // eslint-disable-next-line i18next/no-literal-string -- IndexedDB key path
        db.createObjectStore(WORLD_META_STORE, { keyPath: 'id' });
        metaCreated = true;
      } else if (event.oldVersion < 3) {
        // A row derived without the gate can hold fields read from content this app cannot read.
        rederive = true;
      }
    };
    request.onblocked = () => onBlocked?.();
    request.onsuccess = () => {
      const db = request.result;
      db.addEventListener('versionchange', () => db.close());
      // Saves read sticky fields from metadata, so it is filled before anyone gets the connection.
      // A failed fill leaves the gaps to the list read, which rebuilds them.
      if (metaCreated) readAllWorldMeta(db).catch(() => {}).then(() => resolve(db));
      // Rows are derived in place: a record that no longer reads keeps the row that names it.
      else if (rederive) rederiveAllWorldMeta(db).catch(() => {}).then(() => resolve(db));
      else resolve(db);
    };
    // eslint-disable-next-line i18next/no-literal-string -- developer fallback for a browser error with no message; runs in the JSON file worker (ruling B)
    request.onerror = () => reject(atCaller(origin, request.error, 'Could not open the world library'));
  });
}

/** A transaction over both library stores. */
export function libraryTransaction(db: IDBDatabase, mode: IDBTransactionMode): IDBTransaction {
  return db.transaction([WORLD_STORE, WORLD_META_STORE], mode);
}

/** Write a whole world record and its metadata in `transaction`. */
export function putWorldRecord(transaction: IDBTransaction, record: StoredWorldShape): IDBRequest {
  transaction.objectStore(WORLD_META_STORE).put(worldMetaOf(record));
  return transaction.objectStore(WORLD_STORE).put(record);
}

/** Delete a world record and its metadata in `transaction`. */
export function deleteWorldRecord(transaction: IDBTransaction, id: string): IDBRequest {
  transaction.objectStore(WORLD_META_STORE).delete(id);
  return transaction.objectStore(WORLD_STORE).delete(id);
}

/** Write whole world records and their metadata in one transaction. */
export async function putWorldRecords(db: IDBDatabase, records: readonly StoredWorldShape[]): Promise<void> {
  const transaction = libraryTransaction(db, 'readwrite');
  for (const record of records) putWorldRecord(transaction, record);
  await transactionDone(transaction);
  for (const record of records) announceWorldSaved(record.id);
}

/** One world's metadata record, or undefined when it is not stored or can't be read. */
export async function readWorldMeta(db: IDBDatabase, id: string): Promise<WorldMetaRecord | undefined> {
  const meta = await readOrNull<unknown>(
    db.transaction([WORLD_META_STORE], 'readonly').objectStore(WORLD_META_STORE).get(id),
  );
  if (!isReadable(meta)) return undefined;
  const row = meta as WorldMetaRecord;
  if (!derivesAgain(row)) return row;
  return (await rebuildWorldMeta(db, [id])).meta[0] ?? row;
}

/** A locked row whose format this app now reads, so it is derived again on read. */
const derivesAgain = (row: WorldMetaRecord): boolean =>
  row.lockedFormat !== undefined && row.lockedFormat <= READABLE_FORMATS.world;

/** The library's metadata, and the stored worlds that have none and can't be read to derive it. */
export interface WorldMetaRead {
  meta: WorldMetaRecord[];
  unreadable: string[];
}

/** Read `ids` from the world store. A refused read aborts a read-write transaction, so reads run read-only. */
function readWorldRecords(db: IDBDatabase, ids: string[]): Promise<unknown[]> {
  const worlds = db.transaction([WORLD_STORE], 'readonly').objectStore(WORLD_STORE);
  return Promise.all(ids.map((id) => readOrNull<unknown>(worlds.get(id))));
}

/** Derive and store metadata for `ids` from their world records. */
async function rebuildWorldMeta(db: IDBDatabase, ids: string[]): Promise<WorldMetaRead> {
  const records = await readWorldRecords(db, ids);
  const readable = ids.filter((_, index) => isReadable(records[index]));
  const read: WorldMetaRead = { meta: [], unreadable: ids.filter((id) => !readable.includes(id)) };
  if (readable.length === 0) return read;

  // Read again where the write happens, so a save landing between the two passes is never overwritten.
  const transaction = libraryTransaction(db, 'readwrite');
  const worlds = transaction.objectStore(WORLD_STORE);
  for (const id of readable) {
    const request = worlds.get(id);
    request.onsuccess = () => {
      if (!isReadable(request.result)) return;
      const meta = worldMetaOf(request.result as StoredWorldShape);
      transaction.objectStore(WORLD_META_STORE).put(meta);
      read.meta.push(meta);
    };
  }
  await transactionDone(transaction);
  return read;
}

/** Derive the row of every stored world that reads. */
async function rederiveAllWorldMeta(db: IDBDatabase): Promise<void> {
  const ids = await promisifyRequest(db.transaction([WORLD_STORE], 'readonly').objectStore(WORLD_STORE).getAllKeys());
  await rebuildWorldMeta(db, ids.map(String));
}

/**
 * Every metadata record in the library.
 *
 * A stored world whose metadata is missing or unreadable gets it rebuilt from its world record. One bad
 * row would otherwise hide the whole library.
 */
export async function readAllWorldMeta(db: IDBDatabase): Promise<WorldMetaRead> {
  const [meta, worldIds] = await Promise.all([
    getAllReadable<WorldMetaRecord>(db, WORLD_META_STORE),
    promisifyRequest(db.transaction([WORLD_STORE], 'readonly').objectStore(WORLD_STORE).getAllKeys()),
  ]);
  // A locked row whose format this app now reads is derived again, like a missing one.
  const kept = meta.filter((m) => !derivesAgain(m));
  const listed = new Set(kept.map((m) => m.id));
  const missing = worldIds.map(String).filter((id) => !listed.has(id));
  if (missing.length === 0) return { meta: kept, unreadable: [] };

  const rebuilt = await rebuildWorldMeta(db, missing);
  return {
    meta: [...kept, ...rebuilt.meta].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
    unreadable: rebuilt.unreadable,
  };
}

/**
 * Delete a world's entry only while its record still can't be read.
 *
 * @returns False when the record reads again, as after a backup restore, and nothing was deleted
 */
export async function deleteUnreadableWorld(db: IDBDatabase, id: string): Promise<boolean> {
  try {
    return await deleteIfNull(db, id);
  } catch {
    // A lost file refuses the read and aborts that transaction, so the check runs read-only before the delete.
  }
  const [record] = await readWorldRecords(db, [id]);
  if (isReadable(record)) return false;
  const transaction = libraryTransaction(db, 'readwrite');
  deleteWorldRecord(transaction, id);
  await transactionDone(transaction);
  return true;
}

/** Delete the entry if its record reads back as null, with the check and the delete in one transaction. */
async function deleteIfNull(db: IDBDatabase, id: string): Promise<boolean> {
  const transaction = libraryTransaction(db, 'readwrite');
  let deleted = false;
  const read = transaction.objectStore(WORLD_STORE).get(id);
  read.onsuccess = () => {
    if (isReadable(read.result)) return;
    deleteWorldRecord(transaction, id);
    deleted = true;
  };
  await transactionDone(transaction);
  return deleted;
}
