/**
 * The merge categories for worlds, saves, entities and dictionaries: the folder's snapshot from its own
 * stores, the AppData snapshot and records through the desktop bridge, and the writes through the Backup &
 * Restore store targets.
 */
import { i18n } from '@/i18n/instance';
import type { SaveRecord } from '@/types';
import { autosaveMark, autosavesOverLimit, timestampTime, type AutosaveMark } from '@/lib/autosaveLimit';
import { getAllReadable } from '@/lib/idb';
import { isUnchangedDefaultWorld } from '@/lib/defaultWorlds';
import { libraryRevision } from '@/lib/linkedContent';
import { STORE_TARGETS } from '@/lib/backupRestore';
import { getAllSaveRecords, getOrder, getSaveRecord, copySaveRecord, setOrder } from '@/components/modals/dbUtils';
import { openWorldLibrary, readAllWorldMeta } from '@/lib/worldLibrary';
import type { IdRecord } from '@/lib/backupIndex';
import type { SaveMeta } from '@/lib/saveOrdering';
import { sourceIsNewer, type MergeCategory, type MergeItem } from './engine';
import type { ProfileMergeBridge, SourceSummary } from './bridge';
import { appendedSaveOrders, importedSave } from './saveOrder';
import { modelFolderCategory, settingsCategory } from './settings';
import { readRecord, sourceItems, textOr } from './sourceRead';
import { localStoreCategories } from './localCategories';
import { modelsCategory } from './modelsCategory';
import { mascotsCategory } from './mascotsCategory';
import { MERGE_KEYS } from './keys';

type LibraryKey = typeof MERGE_KEYS.worlds | typeof MERGE_KEYS.entities | typeof MERGE_KEYS.dictionaries;

/** A library category's name, in the UI Language of the moment. */
function labelOf(key: LibraryKey | typeof MERGE_KEYS.saves): string {
  switch (key) {
    case MERGE_KEYS.worlds: return i18n.t(($) => $.game.profileMergeCopy.worlds);
    case MERGE_KEYS.saves: return i18n.t(($) => $.game.profileMergeCopy.saves);
    case MERGE_KEYS.entities: return i18n.t(($) => $.game.profileMergeCopy.entities);
    case MERGE_KEYS.dictionaries: return i18n.t(($) => $.game.profileMergeCopy.dictionaries);
  }
}

interface Stamped {
  id: string;
  name?: unknown;
  editedAt?: string;
  downloadedAt?: string;
  createdAt?: string;
  dirty?: boolean;
}

/** The stamp of a default world nobody changed: its seed time is no edit, so any edited or downloaded copy is newer. */
const UNCHANGED_DEFAULT_STAMP = new Date(0).toISOString();

const worldStamp = (record: Stamped): string | undefined =>
  (isUnchangedDefaultWorld(record) ? UNCHANGED_DEFAULT_STAMP : libraryRevision(record) || undefined);

const libraryItem = (record: Stamped): MergeItem => ({
  id: record.id,
  label: textOr(record.name, record.id),
  stamp: libraryRevision(record) || undefined,
  size: 0,
});

const saveTimestamp = (record: SaveRecord): string | undefined => record.currentState?.timestamp || undefined;

const librarySummaryStamp = (summary: SourceSummary) => libraryRevision(summary) || undefined;

/** Open a database, run `task` on it, and close it whatever happens. */
async function withDb<T>(open: () => Promise<IDBDatabase>, task: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await open();
  try {
    return await task(db);
  } finally {
    db.close();
  }
}

const worldTargets = () => withDb(openWorldLibrary, async (db) => (await readAllWorldMeta(db)).meta.map((meta) => ({ ...libraryItem(meta), stamp: worldStamp(meta) })));

const storeTargets = (key: Exclude<LibraryKey, typeof MERGE_KEYS.worlds>) => withDb(STORE_TARGETS[key].open, async (db) =>
  (await getAllReadable<Stamped>(db, STORE_TARGETS[key].store)).filter((r) => typeof r.id === 'string').map(libraryItem));

const writeLibrary = (key: LibraryKey, record: IdRecord) => withDb(STORE_TARGETS[key].open, (db) => STORE_TARGETS[key].write(db, [record]));

function libraryCategory(bridge: ProfileMergeBridge, key: LibraryKey): MergeCategory {
  return {
    key,
    label: labelOf(key),
    stamped: true,
    unit: 'items',
    target: () => (key === MERGE_KEYS.worlds ? worldTargets() : storeTargets(key)),
    source: () => sourceItems(bridge, key, key === MERGE_KEYS.worlds ? worldStamp : librarySummaryStamp),
    copy: async (item) => writeLibrary(key, await readRecord(bridge, key, item.id)),
  };
}

const saveMeta = (record: SaveRecord): SaveMeta => ({
  id: record.id,
  name: record.name,
  worldId: record.worldId,
  worldName: record.currentState?.worldName ?? null,
  timestamp: record.currentState?.timestamp ? Date.parse(record.currentState.timestamp) : 0,
});

async function appendImportedSaves(added: MergeItem[]): Promise<void> {
  const saves = (await getAllSaveRecords()).map(saveMeta);
  const worlds = await withDb(openWorldLibrary, async (db) => (await readAllWorldMeta(db)).meta.map((meta) => ({ id: meta.id, name: meta.name })));
  const orders = await appendedSaveOrders(saves, worlds, added.map((item) => item.id), getOrder);
  for (const order of orders) await setOrder(order.key, order.ids);
}

const summaryMark = (summary: SourceSummary): AutosaveMark | undefined => (summary.autosave
  ? { worldId: summary.worldId, worldName: summary.worldName ?? null, time: timestampTime(summary.timestamp) }
  : undefined);

/** The folder's saves as the merge leaves them: an autosave it replaces takes the AppData copy's time. */
function afterReplace(target: MergeItem[], source: MergeItem[]): MergeItem[] {
  const theirs = new Map(source.map((item) => [item.id, item] as const));
  return target.map((mine) => {
    const item = theirs.get(mine.id);
    return mine.autosave && item && sourceIsNewer(item, mine)
      ? { ...mine, autosave: { ...mine.autosave, time: timestampTime(item.stamp) } }
      : mine;
  });
}

function savesCategory(bridge: ProfileMergeBridge, autosavesKept: number): MergeCategory {
  return {
    key: MERGE_KEYS.saves,
    label: labelOf(MERGE_KEYS.saves),
    stamped: true,
    unit: 'items',
    target: async () => (await getAllSaveRecords()).map((record) => ({
      id: record.id,
      label: textOr(record.name, record.id),
      stamp: saveTimestamp(record),
      size: 0,
      autosave: autosaveMark(record),
    })),
    source: () => sourceItems(bridge, MERGE_KEYS.saves, (summary) => summary.timestamp, undefined, summaryMark),
    idsOverLimit: (source, target) => autosavesOverLimit(afterReplace(target, source), source, autosavesKept),
    copy: async (item) => {
      // The AppData profile wrote this record as a SaveRecord; the read boundary migrates its shape on load.
      const record = (await readRecord(bridge, MERGE_KEYS.saves, item.id)) as unknown as SaveRecord;
      await copySaveRecord(importedSave(record, await getSaveRecord(item.id)));
    },
    finish: appendImportedSaves,
  };
}

/** The categories this build merges. `autosavesKept` is the Autosaves Kept setting, which limits the autosaves that come over. */
export function mergeCategories(bridge: ProfileMergeBridge, autosavesKept: number): MergeCategory[] {
  return [
    settingsCategory(bridge),
    modelFolderCategory(bridge),
    libraryCategory(bridge, MERGE_KEYS.dictionaries),
    libraryCategory(bridge, MERGE_KEYS.entities),
    libraryCategory(bridge, MERGE_KEYS.worlds),
    savesCategory(bridge, autosavesKept),
    mascotsCategory(bridge),
    ...localStoreCategories(bridge),
    modelsCategory(bridge),
  ];
}
