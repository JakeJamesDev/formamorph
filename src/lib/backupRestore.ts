/**
 * Writing a backup's records back into storage. Free of the DOM and of other workers, so the JSON file
 * worker runs the whole restore: read, optimize, and write each record in turn.
 */
import type { SaveRecord } from '@/types';
import { base64Chunks } from './blobBase64';
import { getReadable, openDatabase, transactionDone } from './idb';
import type { DatabaseName } from './databaseNames';
import { PLAYER_STORES } from '../../electron/playerStores.cjs';
import { writeSaveRecord } from '@/components/modals/dbUtils';
import { unpackSaveOrKeep } from './savePack';
import { raiseLibraryWrite } from './libraryWriteSignal';
import { WORLD_LIBRARY_DB, WORLD_STORE, isUneditedDefault, openWorldLibrary, putWorldRecords, readWorldMeta } from './worldLibrary';
import {
  RECORD_IMAGES,
  readBackupMascotImage,
  readBackupRecord,
  recordData,
  type BackupCategory,
  type BackupEntry,
  type BackupIndex,
  type IdRecord,
  type LibraryCategory,
} from './backupIndex';
import type { ImageCodec, OptimizeMode } from './imageOptimCore';
import { encodeImageDataUrl, measureImageDataUrl } from './imageEncode';

/** One id-keyed backup store: where it lives, how to open its database, and how to write records into it. */
export interface StoreTarget {
  db: DatabaseName;
  store: string;
  open(): Promise<IDBDatabase>;
  write(db: IDBDatabase, records: IdRecord[]): Promise<void>;
}

/** A store whose database holds that one store at version 1. */
const plainTarget = ({ db, store }: { db: DatabaseName; store: string }): StoreTarget => ({
  db,
  store,
  // eslint-disable-next-line i18next/no-literal-string -- an IndexedDB key path
  open: () => openDatabase(db, 1, [{ name: store, keyPath: 'id' }]),
  write: async (conn, records) => {
    const transaction = conn.transaction([store], 'readwrite');
    for (const record of records) transaction.objectStore(store).put(record);
    await transactionDone(transaction);
  },
});

/** Each id-keyed store of a category (saves are handled via dbUtils, which owns the v2 schema). */
export const STORE_TARGETS: Record<Exclude<LibraryCategory, 'saves'>, StoreTarget> = {
  worlds: { db: WORLD_LIBRARY_DB, store: WORLD_STORE, open: () => openWorldLibrary(), write: putWorldRecords },
  entities: plainTarget(PLAYER_STORES.entities),
  dictionaries: plainTarget(PLAYER_STORES.dictionaries),
  avatars: plainTarget(PLAYER_STORES.avatars),
  statTemplates: plainTarget(PLAYER_STORES.statTemplates),
};

/** The store of the images that Mascots reference. */
export const MASCOT_IMAGES: StoreTarget = plainTarget(PLAYER_STORES.mascotImages);

async function writeStore(target: StoreTarget, records: IdRecord[]): Promise<void> {
  if (!records.length) return;
  const db = await target.open();
  try {
    await target.write(db, records);
  } finally {
    db.close();
  }
}

/** Write records for one category back into its store (saves route through the dbUtils helper). */
async function restoreCategory(category: LibraryCategory, records: IdRecord[]): Promise<void> {
  if (category === 'saves') {
    for (const rec of records) await writeSaveRecord(unpackSaveOrKeep(rec) as unknown as SaveRecord);
    return;
  }
  await writeStore(STORE_TARGETS[category], records);
}

/** Whether this device holds a Mascot image that a backup could read to its end. A row can outlive its file. */
export async function holdsMascotImage(db: IDBDatabase, id: string): Promise<boolean> {
  const row = (await getReadable(db, MASCOT_IMAGES.store, id)) as { blob?: Blob } | null | undefined;
  if (!row?.blob) return false;
  const chunks = base64Chunks(row.blob);
  try {
    while (!(await chunks.next()).done);
    return true;
  } catch {
    return false;
  }
}

/** Write each image that `mascots` reference, that the backup holds, and that this device lacks or can't read. */
async function restoreMascotImages(index: BackupIndex, mascots: BackupEntry[], onWrite: () => void): Promise<void> {
  const wanted = new Set(mascots.flatMap(({ imageIds = [] }) => imageIds));
  const held = index.data.mascotImages.filter(({ id }) => wanted.has(id));
  if (!held.length) return;
  const db = await MASCOT_IMAGES.open();
  try {
    for (const { file, ...entry } of held) {
      if (!file || await holdsMascotImage(db, entry.id)) continue;
      const image = await readBackupMascotImage(index, { ...entry, file });
      onWrite();
      await MASCOT_IMAGES.write(db, [image]);
    }
  } finally {
    db.close();
  }
}

/** Whether a world is stored now that is not an unchanged default. */
async function storedWorldBlocks(id: string): Promise<boolean> {
  const db = await openWorldLibrary();
  try {
    const meta = await readWorldMeta(db, id);
    return meta !== undefined && !isUneditedDefault(meta);
  } finally {
    db.close();
  }
}

/** Per-category split of a backup against what's already stored: `fresh` ids are new, `conflicts` collide. */
export interface CategoryPlan {
  category: BackupCategory;
  fresh: BackupEntry[];
  conflicts: BackupEntry[];
}

export type RestoreCounts = Record<BackupCategory, { added: number; overwritten: number; skipped: number }>;

/**
 * Apply the plans: always write `fresh` records; write `conflicts` only for categories the user chose to
 * overwrite. Each record is read, passed through `transform`, and written before the next is read, so
 * only one is held at a time. The player can change a default world after the plan was made, so
 * a `fresh` world with their content is checked again before its write. Returns per-category counts of what
 * was written vs. skipped. A Mascot's images are written here, for a skipped Mascot too, but the Mascot list is
 * the page's to write: this thread can't reach it.
 */
export async function applyBackup(
  index: BackupIndex,
  plans: CategoryPlan[],
  overwrite: Record<BackupCategory, boolean>,
  transform: (category: BackupCategory, record: IdRecord) => Promise<IdRecord> = async (_, r) => r,
): Promise<RestoreCounts> {
  const result = {} as RestoreCounts;
  let wrote = false;
  try {
    for (const plan of plans) {
      const conflictsToWrite = overwrite[plan.category] ? plan.conflicts : [];
      let lateConflicts = 0;
      if (plan.category === 'mascots') await restoreMascotImages(index, [...plan.fresh, ...plan.conflicts], () => { wrote = true; });
      else for (const entry of [...plan.fresh, ...conflictsToWrite]) {
        const record = await transform(plan.category, await readBackupRecord(index, entry));
        if (entry.playerContent && !overwrite[plan.category] && await storedWorldBlocks(entry.id)) {
          lateConflicts++;
          continue;
        }
        // Set first: a write that fails midway may still have changed the library.
        wrote = true;
        await restoreCategory(plan.category, [record]);
      }
      result[plan.category] = {
        added: plan.fresh.length - lateConflicts,
        overwritten: conflictsToWrite.length,
        skipped: overwrite[plan.category] ? 0 : plan.conflicts.length + lateConflicts,
      };
    }
    return result;
  } finally {
    // One signal when the restore ends, and also when it fails after writing.
    if (wrote) raiseLibraryWrite();
  }
}

/** Everything a restore needs; structured-cloneable, so it crosses into the worker as is. */
export interface RestoreRequest {
  index: BackupIndex;
  /** Only the ticked entries. */
  plans: CategoryPlan[];
  overwrite: Record<BackupCategory, boolean>;
  /** How to handle each category's images; a missing category keeps them as they are. */
  modes: Partial<Record<BackupCategory, OptimizeMode>>;
  /** Probed on the main thread, which has a DOM canvas to probe with. */
  webpSupported: boolean;
}

/** Whether a restore with `modes` re-encodes this category's images. */
export const optimizes = (modes: RestoreRequest['modes'], category: BackupCategory): boolean =>
  !!RECORD_IMAGES[category] && (modes[category] ?? 'off') !== 'off';

/**
 * Restore the ticked records, optimizing images on this thread per the chosen modes.
 * `onProgress(done)` counts images as they finish, across the whole restore.
 */
export async function restoreBackup(request: RestoreRequest, onProgress: (done: number) => void = () => {}): Promise<RestoreCounts> {
  const { modes, webpSupported } = request;
  const codec: ImageCodec = {
    encode: (url, maxDim, { lossless, allowGrow } = {}) =>
      encodeImageDataUrl(url, maxDim, webpSupported, lossless, allowGrow),
    measure: measureImageDataUrl,
  };
  let done = 0;
  const transform = async (category: BackupCategory, rec: IdRecord): Promise<IdRecord> => {
    const images = RECORD_IMAGES[category];
    const data = recordData(rec);
    const mode = modes[category] ?? 'off';
    if (!images || !data || mode === 'off') return rec;
    const optimized = await images.optimize(codec, { ...rec, data }, mode, (d) => onProgress(done + d));
    done += images.count(data);
    return optimized;
  };
  return applyBackup(request.index, request.plans, request.overwrite, transform);
}
