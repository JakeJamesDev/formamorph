/**
 * Building a backup file: each record is read, serialized and compressed before the next is read. DOM-free,
 * so the JSON file worker runs it.
 */
import { STORE_NAME, initDB } from '@/components/modals/dbUtils';
import { BACKUP_CATEGORIES, type BackupCategory, type IdRecord } from './backupIndex';
import { STORE_TARGETS } from './backupRestore';
import { gzipInto } from './gzip';
import { getReadable, isReadable, withLiveConnection } from './idb';
import { supporterCopyAllows, type SupporterCopyAction, type SupporterCopyTarget } from './supporterCopy';
import { APP_VERSION } from './version';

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

/** The JSON of a category's selected records, each read when the one before it has been taken. Skips a record
 *  that is gone, unreadable, or barred from backups. */
async function* categoryJson(category: BackupCategory, ids: Set<string>): AsyncGenerator<string> {
  const store = category === 'saves' ? STORE_NAME : STORE_TARGETS[category].store;
  const own = category === 'saves' ? null : await STORE_TARGETS[category].open();
  // A transaction per record: one can't stay open while the sink catches up.
  const read = (id: string) => (own
    ? getReadable(own, store, id)
    : withLiveConnection(initDB, (db) => getReadable(db, store, id)));
  try {
    for (const id of ids) {
      const record = await read(id);
      if (isReadable(record) && supporterCopyAllows(record as SupporterCopyTarget, backupAction(category))) {
        yield JSON.stringify(record);
      }
    }
  } finally {
    own?.close();
  }
}

/** The bundle's JSON in pieces, at most one record in each. */
async function* bundleJson(selection: BackupSelection, exportedAt: string): AsyncGenerator<string> {
  const header: Omit<BackupBundle, 'data'> = { formamorphBackup: BACKUP_FORMAT, appVersion: APP_VERSION, exportedAt };
  // eslint-disable-next-line i18next/no-literal-string -- JSON
  yield `${JSON.stringify(header).slice(0, -1)},"data":{`;
  for (const [n, category] of BACKUP_CATEGORIES.entries()) {
    yield `${n ? ',' : ''}${JSON.stringify(category)}:[`;
    let first = true;
    for await (const json of categoryJson(category, selection[category] ?? new Set())) {
      if (!first) yield ',';
      first = false;
      yield json;
    }
    yield ']';
  }
  yield '}}';
}

/**
 * Write the selected records to `sink` as a gzip backup file, stamped with `exportedAt`. Closes the sink when the
 * backup is complete and aborts it on a failure.
 */
export const writeBackup = (selection: BackupSelection, exportedAt: string, sink: WritableStream<Uint8Array>): Promise<void> =>
  gzipInto(bundleJson(selection, exportedAt), sink);
