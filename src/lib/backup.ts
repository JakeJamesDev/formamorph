/**
 * Full-library backup bundle: export every world, save, library entity, library dictionary, and the player's
 * own Avatars into one self-contained `.json.gz`, and restore it later. Images are already base64-embedded
 * in these records, so the bundle is offline-safe and portable across origins — the fix for itch/web
 * users whose origin-scoped IndexedDB is orphaned when a hosted build updates.
 *
 * Settings, downloaded models, and caches are intentionally excluded: they're either device-local or
 * re-derivable, not irreplaceable authored content.
 */
import { getAllReadable } from '@/lib/idb';
import { WORLD_META_STORE } from '@/lib/worldLibrary';
import { downloadBlob } from '@/lib/downloadBlob';
import { buildBackupInWorker, indexBackupInWorker, restoreBackupInWorker } from '@/lib/jsonFileWorkerUtils';
import { getAllSaveRecords } from '@/components/modals/dbUtils';
import { supporterCopyBlock, type SupporterCopyTarget } from '@/lib/supporterCopy';
import { i18n } from '@/i18n/instance';
import {
  BACKUP_CATEGORIES,
  backupFileProblem,
  itemLabel,
  itemBreadcrumb,
  type BackupCategory,
  type BackupEntry,
  type BackupIndex,
  type IdRecord,
} from '@/lib/backupIndex';
import {
  STORE_TARGETS, applyBackup, optimizes, type CategoryPlan, type RestoreCounts, type RestoreRequest, type StoreTarget,
} from '@/lib/backupRestore';
import { restartBackupReminder } from '@/lib/backupReminder';
import { backupAction, isLeftOut, type BackupBundle, type BackupSelection } from '@/lib/backupWrite';

// Re-exported so importers keep one `@/lib/backup` path; the worker-safe parts live in `backupIndex`,
// `backupRestore` and `backupWrite`.
export { BACKUP_CATEGORIES, itemLabel, applyBackup, optimizes };
export type { BackupCategory, BackupEntry, BackupIndex, IdRecord, CategoryPlan, RestoreCounts, RestoreRequest, BackupBundle, BackupSelection };

/** A category's name in the backup dialog. */
export function categoryLabel(category: BackupCategory): string {
  switch (category) {
    case 'worlds': return i18n.t(($) => $.game.backup.categories.worlds);
    case 'saves': return i18n.t(($) => $.game.backup.categories.saves);
    case 'entities': return i18n.t(($) => $.game.backup.categories.entities);
    case 'dictionaries': return i18n.t(($) => $.game.backup.categories.dictionaries);
    case 'avatars': return i18n.t(($) => $.game.backup.categories.avatars);
  }
}

async function readStore(target: StoreTarget): Promise<IdRecord[]> {
  const db = await target.open();
  try {
    return await getAllReadable<IdRecord>(db, target.store);
  } finally {
    db.close();
  }
}

/** Read one category's records (saves route through the dbUtils helper that owns their v2 schema). */
async function readCategory(category: BackupCategory): Promise<IdRecord[]> {
  return category === 'saves'
    ? ((await getAllSaveRecords()) as unknown as IdRecord[])
    : readStore(STORE_TARGETS[category]);
}

/** Read one category's records for listing; worlds come from the metadata store, without their data. */
function listCategory(category: BackupCategory): Promise<IdRecord[]> {
  return category === 'worlds'
    ? readStore({ ...STORE_TARGETS.worlds, store: WORLD_META_STORE })
    : readCategory(category);
}

/** One selectable line in the backup/restore checklist. */
export interface BackupItem {
  id: string;
  label: string;
  breadcrumb?: string[];
  /** Why the item can't go in a backup; absent when it can. */
  blocked?: string;
}

/** Why a record can't go in a backup, or null. */
const backupBlock = (category: BackupCategory, record: IdRecord): string | null =>
  supporterCopyBlock(record as SupporterCopyTarget, backupAction(category));

/** List every item a backup can hold (id + display label), grouped by category, plus the blocked ones. */
export async function listBackupItems(): Promise<Record<BackupCategory, BackupItem[]>> {
  const out = { worlds: [], saves: [], entities: [], dictionaries: [], avatars: [] } as Record<BackupCategory, BackupItem[]>;
  await Promise.all(
    BACKUP_CATEGORIES.map(async (category) => {
      const listed = (await listCategory(category)).filter((r) => !isLeftOut(category, r.id));
      out[category] = listed.map((r) => {
        const blocked = backupBlock(category, r);
        return { id: r.id, label: itemLabel(r), breadcrumb: itemBreadcrumb(category, r), ...(blocked ? { blocked } : {}) };
      });
    }),
  );
  return out;
}

/** Index a backup file for restore in the JSON file worker. Throws on a file that is not a backup. */
export const readBackupIndex = (file: Blob): Promise<BackupIndex> => indexBackupInWorker(file).catch((err: unknown) => {
  switch (backupFileProblem(err)) {
    case 'notJson': throw new Error(i18n.t(($) => $.game.backup.notJson));
    case 'notBackup': throw new Error(i18n.t(($) => $.game.backup.notBackup));
    case 'damaged': throw new Error(i18n.t(($) => $.game.backup.damaged));
    case null: throw err;
  }
});

/** Pure conflict split — separates incoming items into new vs. already-present by id. */
export function splitByConflict<T extends { id: string }>(
  incoming: T[],
  existingIds: Set<string>,
): { fresh: T[]; conflicts: T[] } {
  const fresh: T[] = [];
  const conflicts: T[] = [];
  for (const rec of incoming) (existingIds.has(rec.id) ? conflicts : fresh).push(rec);
  return { fresh, conflicts };
}

async function existingIdsFor(category: BackupCategory): Promise<Set<string>> {
  return new Set((await listCategory(category)).map((r) => r.id));
}

/** Compare a backup against current storage, yielding one plan per category (for the import summary). */
export async function analyzeBackup(index: BackupIndex): Promise<CategoryPlan[]> {
  return Promise.all(
    BACKUP_CATEGORIES.map(async (category) => ({
      category,
      ...splitByConflict(index.data[category], await existingIdsFor(category)),
    })),
  );
}

/** Restore the ticked records in the JSON file worker. `onProgress(done)` counts optimized images. */
export const restoreBackup = (request: RestoreRequest, onProgress?: (done: number) => void): Promise<RestoreCounts> =>
  restoreBackupInWorker(request, onProgress);

/**
 * Save the selected records to a gzip backup file named for today. A plain download rather than the File
 * System Access save picker: that API's write is blocked in embedded contexts (the itch app's HTML wrapper),
 * where it both errored on overwrite and, via the failed-write fallback, popped a second save dialog. A
 * download is one dialog (or none) and works everywhere.
 */
export async function saveBackup(selection: BackupSelection): Promise<void> {
  const exportedAt = new Date().toISOString();
  const file = await buildBackupInWorker(selection, exportedAt);
  // Not awaited: Android's picker can stay open for as long as the player likes.
  void downloadBlob(file, `formamorph-backup-${exportedAt.slice(0, 10)}.json.gz`).then((saved) => {
    if (saved) restartBackupReminder();
  });
}
