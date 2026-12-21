/**
 * Building a backup file: each record is read, serialized and compressed before the next is read. DOM-free,
 * so the JSON file worker runs it.
 */
import { STORE_NAME, initDB } from '@/components/modals/dbUtils';
import type { StoredModelRecord } from '@/services/ModelStorageService';
import type { VrmData } from '@/types';
import { BACKUP_CATEGORIES, type BackupCategory, type IdRecord } from './backupIndex';
import { STORE_TARGETS } from './backupRestore';
import { FILE_KEY } from './backupScan';
import { base64Chunks } from './blobBase64';
import { isBundledAvatar } from './defaultAvatar';
import { wrappedAvatar, type FlatAvatar } from './flatAvatar';
import { gzipInto } from './gzip';
import { getAllReadable, getReadable, isReadable, promisifyRequest, withLiveConnection } from './idb';
import { supporterCopyAllows, type SupporterCopyAction, type SupporterCopyTarget } from './supporterCopy';
import { APP_VERSION } from './version';
import { WORLD_META_STORE, isUneditedDefault, type WorldMetaRecord } from './worldLibrary';

/** Bumped only if the bundle's shape changes incompatibly; readers warn on a newer value but still try. */
export const BACKUP_FORMAT = 1;

/** The JSON a backup file holds, compressed. */
export interface BackupBundle {
  formamorphBackup: number;
  appVersion: string;
  exportedAt: string;
  data: Record<BackupCategory, IdRecord[]>;
}

/** Per-category sets of the record ids to include. A missing or empty set means "none from that category". */
export type BackupSelection = Partial<Record<BackupCategory, Set<string>>>;

/** The Supporter Copy action a category's records must allow. A stamped save holds a Supporter world's books. */
export const backupAction = (category: BackupCategory): SupporterCopyAction => (category === 'saves' ? 'exportSave' : 'backup');

/** Whether a backup never holds the record, because it is an Avatar this build bundles. */
export const isLeftOut = (category: BackupCategory, id: string): boolean => category === 'avatars' && isBundledAvatar(id);

/**
 * An Avatar's JSON in pieces, its file as base64 in the last member. Yields nothing when the file can't be read
 * from the start. A read that fails later throws, because part of the record is already written.
 */
async function* avatarJson(stored: StoredModelRecord | FlatAvatar): AsyncGenerator<string> {
  const record = wrappedAvatar(stored);
  const { blob, ...data }: Partial<VrmData> = record.data ?? {};
  if (!blob) return;
  const chunks = base64Chunks(blob);
  let first;
  try {
    first = await chunks.next();
  } catch {
    return;
  }
  yield JSON.stringify({ ...record, data, [FILE_KEY]: '' }).slice(0, -2);
  if (!first.done) yield first.value;
  yield* chunks;
  yield '"}';
}

/** The JSON of a category's selected records in pieces, comma-separated. Each record is read when the one before
 *  it has been taken. Skips a record that is gone, unreadable, or barred from backups. */
async function* categoryJson(category: BackupCategory, ids: Set<string>): AsyncGenerator<string> {
  const store = category === 'saves' ? STORE_NAME : STORE_TARGETS[category].store;
  const own = category === 'saves' ? null : await STORE_TARGETS[category].open();
  // A transaction per record: one can't stay open while the sink catches up.
  const read = (id: string) => (own
    ? getReadable(own, store, id)
    : withLiveConnection(initDB, (db) => getReadable(db, store, id)));
  let separator = '';
  try {
    for (const id of ids) {
      const record = isLeftOut(category, id) ? null : await read(id);
      if (!isReadable(record) || !supporterCopyAllows(record as SupporterCopyTarget, backupAction(category))) continue;
      const pieces = category === 'avatars' ? avatarJson(record as StoredModelRecord | FlatAvatar) : [JSON.stringify(record)];
      let started = false;
      for await (const piece of pieces) {
        if (!started) yield separator;
        started = true;
        yield piece;
      }
      if (started) separator = ',';
    }
  } finally {
    own?.close();
  }
}

/** Stops a bundle that holds no record. */
class EmptyBundle extends Error {}

/** The bundle's JSON in pieces, at most one record in each. With `refuseEmpty`, one that holds no record throws {@link EmptyBundle}. */
async function* bundleJson(selection: BackupSelection, exportedAt: string, refuseEmpty = false): AsyncGenerator<string> {
  const header: Omit<BackupBundle, 'data'> = { formamorphBackup: BACKUP_FORMAT, appVersion: APP_VERSION, exportedAt };
  // eslint-disable-next-line i18next/no-literal-string -- JSON
  yield `${JSON.stringify(header).slice(0, -1)},"data":{`;
  let empty = true;
  for (const [n, category] of BACKUP_CATEGORIES.entries()) {
    yield `${n ? ',' : ''}${JSON.stringify(category)}:[`;
    for await (const json of categoryJson(category, selection[category] ?? new Set())) {
      empty = false;
      yield json;
    }
    yield ']';
  }
  if (empty && refuseEmpty) throw new EmptyBundle();
  yield '}}';
}

/**
 * Write the selected records to `sink` as a gzip backup file, stamped with `exportedAt`. Closes the sink when the
 * backup is complete and aborts it on a failure.
 */
export const writeBackup = (selection: BackupSelection, exportedAt: string, sink: WritableStream<Uint8Array>): Promise<void> =>
  gzipInto(bundleJson(selection, exportedAt), sink);

/** Every stored record by id, except bundled worlds the player has not changed: they load again on their own. */
async function autoBackupSelection(): Promise<BackupSelection> {
  const selection: BackupSelection = {};
  for (const category of BACKUP_CATEGORIES) {
    if (category === 'saves') {
      selection.saves = await withLiveConnection(initDB, (db) => storedIds(db, STORE_NAME));
      continue;
    }
    const target = STORE_TARGETS[category];
    const db = await target.open();
    try {
      const ids = await storedIds(db, target.store);
      if (category === 'worlds') {
        const metas = await getAllReadable<WorldMetaRecord>(db, WORLD_META_STORE);
        for (const meta of metas) if (isUneditedDefault(meta)) ids.delete(meta.id);
      }
      selection[category] = ids;
    } finally {
      db.close();
    }
  }
  return selection;
}

/** The ids alone, so no record is read before its turn. */
const storedIds = async (db: IDBDatabase, store: string): Promise<Set<string>> =>
  new Set((await promisifyRequest(db.transaction([store], 'readonly').objectStore(store).getAllKeys())) as string[]);

/**
 * Write everything an auto backup holds to `sink`, as {@link writeBackup} does. Resolves with false, and aborts
 * the sink, when there is nothing to back up.
 */
export async function writeAutoBackup(exportedAt: string, sink: WritableStream<Uint8Array>): Promise<boolean> {
  try {
    await gzipInto(bundleJson(await autoBackupSelection(), exportedAt, true), sink);
    return true;
  } catch (error) {
    if (error instanceof EmptyBundle) return false;
    throw error;
  }
}
