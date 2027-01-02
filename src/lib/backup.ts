/**
 * Full-library backup bundle: export every world, save, library entity, library dictionary, and the player's own
 * Avatars, Code Templates and Mascots into one self-contained `.json.gz`, and restore it later. Images are already base64-embedded
 * in these records, so the bundle is offline-safe and portable across origins — the fix for itch/web
 * users whose origin-scoped IndexedDB is orphaned when a hosted build updates.
 *
 * Settings, downloaded models, and caches are intentionally excluded: they're either device-local or
 * re-derivable, not irreplaceable authored content.
 */
import { countUnreadable, getAllReadable, promisifyRequest, withLiveConnection } from '@/lib/idb';
import { isUneditedDefault, openWorldLibrary, readAllWorldMeta, type WorldMetaRecord } from '@/lib/worldLibrary';
import { autosaveMark, autosavesOverLimit } from '@/lib/autosaveLimit';
import { downloadBlob } from '@/lib/downloadBlob';
import { buildBackupInWorker, indexBackupInWorker, restoreBackupInWorker } from '@/lib/jsonFileWorkerUtils';
import { STORE_NAME, getAllSaveRecords, initDB } from '@/components/modals/dbUtils';
import { supporterCopyBlock, type SupporterCopyTarget } from '@/lib/supporterCopy';
import { currentCustomMascots, storeMascots } from '@/components/formaquestion/useHelpSettings';
import { readCustomMascot } from '@/lib/formaquestion/mascotPresets';
import { i18n } from '@/i18n/instance';
import type { SaveRecord } from '@/types';
import {
  BACKUP_CATEGORIES,
  backupFileProblem,
  itemLabel,
  itemBreadcrumb,
  perCategory,
  readBackupRecord,
  type BackupCategory,
  type BackupEntry,
  type BackupIndex,
  type IdRecord,
  type LibraryCategory,
} from '@/lib/backupIndex';
import {
  STORE_TARGETS, applyBackup, optimizes, type CategoryPlan, type RestoreCounts, type RestoreRequest, type StoreTarget,
} from '@/lib/backupRestore';
import { restartBackupReminder } from '@/lib/backupReminder';
import { backupAction, isBundledRecord, type BackupBundle, type BackupSelection } from '@/lib/backupWrite';

// Re-exported so importers keep one `@/lib/backup` path; the worker-safe parts live in `backupIndex`,
// `backupRestore` and `backupWrite`.
export { BACKUP_CATEGORIES, itemLabel, perCategory, applyBackup, optimizes };
export type { BackupCategory, BackupEntry, BackupIndex, IdRecord, CategoryPlan, RestoreCounts, RestoreRequest, BackupBundle, BackupSelection };

/** A category's name in the backup dialog. */
export function categoryLabel(category: BackupCategory): string {
  switch (category) {
    case 'worlds': return i18n.t(($) => $.game.backup.categories.worlds);
    case 'saves': return i18n.t(($) => $.game.backup.categories.saves);
    case 'entities': return i18n.t(($) => $.game.backup.categories.entities);
    case 'dictionaries': return i18n.t(($) => $.game.backup.categories.dictionaries);
    case 'avatars': return i18n.t(($) => $.game.backup.categories.avatars);
    case 'statTemplates': return i18n.t(($) => $.game.backup.categories.statTemplates);
    case 'mascots': return i18n.t(($) => $.game.backup.categories.mascots);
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
async function readCategory(category: LibraryCategory): Promise<IdRecord[]> {
  return category === 'saves'
    ? ((await getAllSaveRecords()) as unknown as IdRecord[])
    : readStore(STORE_TARGETS[category]);
}

/** A category's records for listing, and how many more are stored that the browser can't read. */
interface CategoryListing {
  records: IdRecord[];
  unreadable: number;
}

/** Read one category's records for listing; worlds come as metadata, without their data. */
async function listCategory(category: BackupCategory): Promise<CategoryListing> {
  if (category === 'worlds') {
    const db = await openWorldLibrary();
    try {
      const { meta, unreadable } = await readAllWorldMeta(db);
      return { records: meta as unknown as IdRecord[], unreadable: unreadable.length };
    } finally {
      db.close();
    }
  }
  // An unreadable image is known only when a build reads it. A Mascot has the id and name a list row needs.
  if (category === 'mascots') return { records: currentCustomMascots() as unknown as IdRecord[], unreadable: 0 };
  const records = await readCategory(category);
  return { records, unreadable: await unreadableIn(category, records) };
}

/** How many of a category's stored rows are not in `listed` because the browser can't read them. */
async function unreadableIn(category: Exclude<LibraryCategory, 'worlds'>, listed: IdRecord[]): Promise<number> {
  const have = new Set(listed.map((r) => r.id));
  const count = async (db: IDBDatabase, store: string) => {
    const keys = (await promisifyRequest(db.transaction([store], 'readonly').objectStore(store).getAllKeys())) as string[];
    return countUnreadable(db, store, keys.filter((id) => !have.has(id) && !isBundledRecord(category, id)));
  };
  if (category === 'saves') return withLiveConnection(initDB, (db) => count(db, STORE_NAME));
  const target = STORE_TARGETS[category];
  const db = await target.open();
  try {
    return await count(db, target.store);
  } finally {
    db.close();
  }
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

/** What the library offers a backup. */
export interface BackupListing {
  items: Record<BackupCategory, BackupItem[]>;
  /** Stored items missing from `items` because the browser can't read them. */
  unreadable: number;
}

/** List every item a backup can hold (id + display label), grouped by category, plus the blocked ones. */
export async function listBackupItems(): Promise<BackupListing> {
  let unreadable = 0;
  const out = perCategory((): BackupItem[] => []);
  await Promise.all(
    BACKUP_CATEGORIES.map(async (category) => {
      const found = await listCategory(category);
      unreadable += found.unreadable;
      const listed = found.records.filter((r) => !isBundledRecord(category, r.id));
      out[category] = listed.map((r) => {
        const blocked = backupBlock(category, r);
        return { id: r.id, label: itemLabel(r), breadcrumb: itemBreadcrumb(category, r), ...(blocked ? { blocked } : {}) };
      });
    }),
  );
  return { items: out, unreadable };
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

/** The ids of `records`, the stored ones, that `incoming` collides with. An unchanged default world yields to the player's own copy of it. */
function conflictingIdsFor(category: BackupCategory, incoming: BackupEntry[], records: IdRecord[]): Set<string> {
  const conflicting = new Set(records.map((r) => r.id));
  if (category !== 'worlds') return conflicting;
  // `listCategory` returns world metadata typed as plain records.
  const unchanged = new Set((records as unknown as WorldMetaRecord[]).filter(isUneditedDefault).map((r) => r.id));
  for (const { id, playerContent } of incoming) if (playerContent && unchanged.has(id)) conflicting.delete(id);
  return conflicting;
}

/** What a backup offers one category. */
export interface RestoreOffer extends CategoryPlan {
  /** Autosaves that Autosaves Kept has no room for. A restore leaves them out. */
  overLimit: BackupEntry[];
}

/** Compare a backup against current storage, yielding one offer per category (for the import summary). */
export async function analyzeBackup(index: BackupIndex, autosavesKept: number): Promise<RestoreOffer[]> {
  return Promise.all(
    BACKUP_CATEGORIES.map(async (category) => {
      const incoming = index.data[category];
      const { records } = await listCategory(category);
      const over = category === 'saves'
        ? autosavesOverLimit(records.map((r) => ({ id: r.id, autosave: autosaveMark(r as unknown as SaveRecord) })), incoming, autosavesKept)
        : new Set<string>();
      return {
        category,
        ...splitByConflict(incoming.filter((entry) => !over.has(entry.id)), conflictingIdsFor(category, incoming, records)),
        overLimit: incoming.filter((entry) => over.has(entry.id)),
      };
    }),
  );
}

/** Put the planned Mascots into the Mascot list. Throws when storage refuses the list. */
async function restoreMascotList({ index, plans, overwrite }: RestoreRequest): Promise<void> {
  const plan = plans.find(({ category }) => category === 'mascots');
  if (!plan) return;
  const records = await Promise.all([...plan.fresh, ...(overwrite.mascots ? plan.conflicts : [])].map((entry) => readBackupRecord(index, entry)));
  storeMascots(records.map(readCustomMascot).filter((mascot) => mascot !== null));
}

/**
 * Restore the ticked records: everything in the JSON file worker but the Mascot list, which only the page can
 * write. The list comes last, so a listed Mascot has its images. `onProgress(done)` counts optimized images.
 */
export async function restoreBackup(request: RestoreRequest, onProgress?: (done: number) => void): Promise<RestoreCounts> {
  const counts = await restoreBackupInWorker(request, onProgress);
  await restoreMascotList(request);
  return counts;
}

/**
 * Save the selected records to a gzip backup file named for today. A plain download rather than the File
 * System Access save picker: that API's write is blocked in embedded contexts (the itch app's HTML wrapper),
 * where it both errored on overwrite and, via the failed-write fallback, popped a second save dialog. A
 * download is one dialog (or none) and works everywhere.
 *
 * Returns how many selected records the file lacks. Throws, with no file, when it would hold none of them.
 */
export async function saveBackup(selection: BackupSelection): Promise<number> {
  const exportedAt = new Date().toISOString();
  const { file, leftOut } = await buildBackupInWorker(selection, exportedAt, currentCustomMascots());
  if (!file) throw new Error(i18n.t(($) => $.game.backup.nothingRead));
  // Not awaited: Android's picker can stay open for as long as the player likes.
  void downloadBlob(file, `formamorph-backup-${exportedAt.slice(0, 10)}.json.gz`).then((saved) => {
    if (saved) restartBackupReminder();
  });
  return leftOut;
}
