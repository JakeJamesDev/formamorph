/**
 * Building a backup file: each record is read, serialized and compressed before the next is read. DOM-free,
 * so the JSON file worker runs it.
 */
import { STORE_NAME, initDB } from '@/components/modals/dbUtils';
import type { StoredModelRecord } from '@/services/ModelStorageService';
import type { VrmData } from '@/types';
import { BACKUP_GROUPS, LIBRARY_CATEGORIES, type BackupCategory, type BackupGroup, type IdRecord, type LibraryCategory } from './backupIndex';
import { MASCOT_IMAGES, STORE_TARGETS } from './backupRestore';
import { FILE_KEY } from './backupScan';
import { base64Chunks } from './blobBase64';
import { isBundledAvatar } from './defaultAvatar';
import { wrappedAvatar, type FlatAvatar } from './flatAvatar';
import type { MascotPreset } from './formaquestion/mascotPresets';
import { mascotImageIds } from './formaquestion/mascotRigEdits';
import { blobSink, gzipInto } from './gzip';
import { getAllReadable, getReadable, isReadable, promisifyRequest, withLiveConnection } from './idb';
import { packSave } from './savePack';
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
  data: Record<BackupGroup, IdRecord[]>;
}

/** Per-category sets of the record ids to include. A missing or empty set means "none from that category". */
export type BackupSelection = Partial<Record<BackupCategory, Set<string>>>;

/** The Supporter Copy action a category's records must allow. A stamped save holds a Supporter world's books. */
export const backupAction = (category: BackupCategory): SupporterCopyAction => (category === 'saves' ? 'exportSave' : 'backup');

/** Whether a backup never holds the record, because it is an Avatar this build bundles. */
export const isBundledRecord = (category: BackupCategory, id: string): boolean => category === 'avatars' && isBundledAvatar(id);

/** Stops a build at a record whose file stopped reading partway, because part of the record is already written. */
class CutFile extends Error {
  constructor(readonly id: string, cause: unknown) {
    super(undefined, { cause });
  }
}

/**
 * A record's JSON in pieces, its file as base64 in the last member. Yields nothing when the file can't be read
 * from the start. A read that fails later throws {@link CutFile}.
 */
async function* fileRecordJson(record: { id: string }, blob: Blob | undefined, unread: Unread): AsyncGenerator<string> {
  if (!blob) {
    unread.missing += 1;
    return;
  }
  const chunks = base64Chunks(blob);
  let chunk;
  try {
    chunk = await chunks.next();
  } catch {
    unread.unreadable += 1;
    return;
  }
  yield JSON.stringify({ ...record, [FILE_KEY]: '' }).slice(0, -2);
  while (!chunk.done) {
    yield chunk.value;
    try {
      chunk = await chunks.next();
    } catch (error) {
      throw new CutFile(record.id, error);
    }
  }
  yield '"}';
}

function avatarJson(stored: StoredModelRecord | FlatAvatar, unread: Unread): AsyncGenerator<string> {
  const record = wrappedAvatar(stored);
  const { blob, ...data }: Partial<VrmData> = record.data ?? {};
  return fileRecordJson({ ...record, data } as { id: string }, blob, unread);
}

/** Puts a comma between the records of a group, each given in pieces. A record with no piece takes none. */
async function* commaSeparated(records: AsyncIterable<Iterable<string> | AsyncIterable<string>>): AsyncGenerator<string> {
  let separator = '';
  for await (const pieces of records) {
    let started = false;
    for await (const piece of pieces) {
      if (!started) yield separator;
      started = true;
      yield piece;
    }
    if (started) separator = ',';
  }
}

/** Rows a backup left out though its selection named them. */
interface Unread {
  /** The browser could not read them. */
  unreadable: number;
  /** The row is gone, or it has no file where it needs one. */
  missing: number;
  /** A readable row was barred, as a Supporter Copy is. */
  barred?: boolean;
}

/** The JSON of a category's selected records, each in pieces. Each record is read when the one before
 *  it has been taken. Skips a record barred from backups, and counts one that is unreadable or missing. An Avatar
 *  in `leaveOut` counts as unreadable and is not read. */
async function* categoryRecords(
  category: LibraryCategory, ids: Set<string>, unread: Unread, leaveOut: readonly string[] = [],
): AsyncGenerator<Iterable<string> | AsyncIterable<string>> {
  const store = category === 'saves' ? STORE_NAME : STORE_TARGETS[category].store;
  const own = category === 'saves' ? null : await STORE_TARGETS[category].open();
  // A transaction per record: one can't stay open while the sink catches up.
  const read = (id: string) => (own
    ? getReadable(own, store, id)
    : withLiveConnection(initDB, (db) => getReadable(db, store, id)));
  try {
    for (const id of ids) {
      if (category === 'avatars' && leaveOut.includes(id)) {
        unread.unreadable += 1;
        continue;
      }
      const bundled = isBundledRecord(category, id);
      const record = bundled ? null : await read(id);
      if (record === null && !bundled) unread.unreadable += 1;
      if (record === undefined) unread.missing += 1;
      if (!isReadable(record)) continue;
      if (!supporterCopyAllows(record as SupporterCopyTarget, backupAction(category))) {
        unread.barred = true;
        continue;
      }
      yield category === 'avatars' ? avatarJson(record as StoredModelRecord | FlatAvatar, unread) : [JSON.stringify(category === 'saves' ? packSave(record) : record)];
    }
  } finally {
    own?.close();
  }
}

/** The JSON of each image file the Mascots reference, once each, read and counted as an Avatar is. */
async function* mascotImageRecords(
  mascots: readonly MascotPreset[], unread: Unread, leaveOut: readonly string[],
): AsyncGenerator<AsyncIterable<string>> {
  const ids = new Set(mascots.flatMap(({ rig }) => [...mascotImageIds(rig)]));
  if (!ids.size) return;
  const db = await MASCOT_IMAGES.open();
  try {
    for (const id of ids) {
      const image = leaveOut.includes(id) ? null : (await getReadable(db, MASCOT_IMAGES.store, id)) as { blob?: Blob } | null | undefined;
      if (image === null) unread.unreadable += 1;
      else yield fileRecordJson({ id, type: image?.blob?.type } as { id: string }, image?.blob, unread);
    }
  } finally {
    db.close();
  }
}

/** The Mascots a build writes, and whether they can be the only thing in the file. */
interface MascotPart {
  mascots: readonly MascotPreset[];
  canStandAlone: boolean;
}

/** Stops a bundle that holds no record. */
class EmptyBundle extends Error {}

/** The bundle's JSON in pieces, at most one record in each. One that holds no record throws {@link EmptyBundle}. */
async function* bundleJson(
  selection: BackupSelection, { mascots, canStandAlone }: MascotPart, exportedAt: string, unread: Unread, leaveOut: readonly string[],
): AsyncGenerator<string> {
  const header: Omit<BackupBundle, 'data'> = { formamorphBackup: BACKUP_FORMAT, appVersion: APP_VERSION, exportedAt };
  // eslint-disable-next-line i18next/no-literal-string -- JSON
  yield `${JSON.stringify(header).slice(0, -1)},"data":{`;
  let empty = !canStandAlone || !mascots.length;
  for (const [n, group] of BACKUP_GROUPS.entries()) {
    // The Mascot groups come last, so a bundle that Mascots can't fill stops before it reads and counts their images.
    if (group === 'mascots' && empty) throw new EmptyBundle();
    yield `${n ? ',' : ''}${JSON.stringify(group)}:[`;
    if (group === 'mascots') yield mascots.map((mascot) => JSON.stringify(mascot)).join(',');
    else if (group === 'mascotImages') yield* commaSeparated(mascotImageRecords(mascots, unread, leaveOut));
    else {
      for await (const json of commaSeparated(categoryRecords(group, selection[group] ?? new Set(), unread, leaveOut))) {
        empty = false;
        yield json;
      }
    }
    yield ']';
  }
  yield '}}';
}

/**
 * Set when a build stopped at an Avatar or a Mascot image whose file failed partway. The sink is aborted. Build
 * again into a new sink, with this id added to `leaveOut`.
 */
interface Stopped {
  stoppedAt?: string;
}

/** Write a bundle to `sink`: closed when complete, aborted on a failure or when no record could go in. */
async function writeBundle(
  selection: BackupSelection, mascots: MascotPart, exportedAt: string, sink: WritableStream<Uint8Array>, leaveOut: readonly string[],
): Promise<{ wrote: boolean; unread: Unread } & Stopped> {
  const unread: Unread = { unreadable: 0, missing: 0 };
  try {
    await gzipInto(bundleJson(selection, mascots, exportedAt, unread, leaveOut), sink);
    return { wrote: true, unread };
  } catch (error) {
    if (error instanceof EmptyBundle) return { wrote: false, unread };
    if (error instanceof CutFile) return { wrote: false, unread, stoppedAt: error.id };
    throw error;
  }
}

/** A built backup file, null when none of the selected records could be read, and how many of them it lacks. */
export interface BuiltBackup {
  file: Blob | null;
  leftOut: number;
}

/** What one build of a manual backup did: whether it wrote a file, and how many selected records that file lacks. */
export interface BackupResult extends Stopped {
  wrote: boolean;
  leftOut: number;
}

/**
 * Write the selected records to `sink` as a gzip backup file, stamped with `exportedAt`. Closes the sink when the
 * backup is complete and aborts it on a failure. Reports `wrote: false` when none of the records could be read.
 * The Avatars and Mascot images in `leaveOut` are counted and not read. `customMascots` are the player's own
 * Mascots, which this thread can't read; the selected ones go in with their images.
 */
export async function writeBackup(
  selection: BackupSelection, exportedAt: string, sink: WritableStream<Uint8Array>,
  leaveOut: readonly string[] = [], customMascots: readonly MascotPreset[] = [],
): Promise<BackupResult> {
  const mascots = customMascots.filter(({ id }) => selection.mascots?.has(id));
  const gone = (selection.mascots?.size ?? 0) - mascots.length;
  const { unread, ...result } = await writeBundle(selection, { mascots, canStandAlone: true }, exportedAt, sink, leaveOut);
  return { ...result, leftOut: unread.unreadable + unread.missing + gone };
}

/** Build the selected records' backup file, again from the start for each file that stops reading partway. */
export async function buildBackup(
  selection: BackupSelection, exportedAt: string, customMascots: readonly MascotPreset[] = [],
): Promise<BuiltBackup> {
  const leaveOut: string[] = [];
  for (;;) {
    const { sink, blob } = blobSink('application/gzip');
    const result = await writeBackup(selection, exportedAt, sink, leaveOut, customMascots);
    if (result.stoppedAt === undefined) return { file: result.wrote ? blob() : null, leftOut: result.leftOut };
    leaveOut.push(result.stoppedAt);
  }
}

/** Every stored record by id, except bundled worlds the player has not changed: they load again on their own. */
async function autoBackupSelection(): Promise<BackupSelection> {
  const selection: BackupSelection = {};
  for (const category of LIBRARY_CATEGORIES) {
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

/** What one build of an auto backup did: whether it wrote a file, and how many rows it could not read. */
export interface AutoBackupResult extends Stopped {
  wrote: boolean;
  skipped: number;
}

/**
 * Write everything an auto backup holds to `sink`, as {@link writeBackup} does. Aborts the sink and reports
 * `wrote: false` when there is nothing to back up. Mascots alone do not count as something to back up. A store
 * that fails rejects, and never reads as empty.
 */
export async function writeAutoBackup(
  exportedAt: string, sink: WritableStream<Uint8Array>,
  leaveOut: readonly string[] = [], customMascots: readonly MascotPreset[] = [],
): Promise<AutoBackupResult> {
  const { unread, ...result } = await writeBundle(await autoBackupSelection(), { mascots: customMascots, canStandAlone: false }, exportedAt, sink, leaveOut);
  return { ...result, skipped: unread.unreadable };
}

/** What {@link probeAutoBackup} found. */
export interface AutoBackupProbe {
  hasContent: boolean;
  skipped: number;
  /** Nothing readable of the player's is left. A Supporter Copy counts as theirs, an unreadable row does not. */
  wiped: boolean;
}

/**
 * Whether {@link writeAutoBackup} would write a record, and how many unreadable rows it passed to find out.
 * Stops at the first record that reads to its end, and rejects when a store fails.
 */
export async function probeAutoBackup(): Promise<AutoBackupProbe> {
  const selection = await autoBackupSelection();
  const unread: Unread = { unreadable: 0, missing: 0 };
  for (const category of LIBRARY_CATEGORIES) {
    for (const id of selection[category] ?? []) {
      let found = false;
      try {
        for await (const piece of commaSeparated(categoryRecords(category, new Set([id]), unread))) found ||= piece !== '';
      } catch (error) {
        if (!(error instanceof CutFile)) throw error;
        unread.unreadable += 1;
        continue;
      }
      if (found) return { hasContent: true, skipped: unread.unreadable, wiped: false };
    }
  }
  return { hasContent: false, skipped: unread.unreadable, wiped: !unread.barred };
}

/**
 * Whether the library holds no row at all but unchanged bundled worlds and bundled Avatars. An unreadable row and a
 * Supporter Copy both count as content. Rejects when a store fails.
 */
export async function libraryIsEmpty(): Promise<boolean> {
  const selection = await autoBackupSelection();
  return LIBRARY_CATEGORIES.every((category) => [...selection[category] ?? []].every((id) => isBundledRecord(category, id)));
}
