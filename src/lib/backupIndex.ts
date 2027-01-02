/**
 * Reading a backup file for restore, one record at a time. DOM- and storage-free, so the JSON file
 * worker runs the index pass.
 */
import type { Entity, SaveRecord, VrmData, World } from '@/types';
import { autosaveMark, type AutosaveMark } from './autosaveLimit';
import { gunzip, isGzip } from './gzip';
import { blobFromBase64 } from './blobBase64';
import { BackupShapeError, BackupSyntaxError, FILE_KEY, scanBackupSpans, type Span } from './backupScan';
import { countWorldImages } from './mediaIndex';
import { embeddedImageFiles } from './entityImages';
import { fixedEnglish } from './fixedEnglish';
import { storedRigImageIds } from './formaquestion/mascot';
import { isCustomMascotRow } from './formaquestion/mascotPresets';
import { PLAYER_STORES } from '../../electron/playerStores.cjs';
import { coverData } from './mediaImages';
import { holdsPlayerContent, type WorldMetaRecord } from './worldLibrary';
import { applyEntityImagesOptimize, applyWorldOptimize, type ImageCodec, type OptimizeMode } from './imageOptimCore';

/** Why a file is not a readable backup. */
export type BackupFileProblem = 'notJson' | 'notBackup' | 'damaged';

/** Error names that carry the problem across the worker, which passes only `name` and `message`. */
/* eslint-disable i18next/no-literal-string -- error class names */
const problemNames: Record<BackupFileProblem, string> = {
  notJson: 'BackupNotJsonError', notBackup: 'NotABackupError', damaged: 'BackupDamagedError',
};
/* eslint-enable i18next/no-literal-string */

const problemMessages: Record<BackupFileProblem, string> = {
  notJson: fixedEnglish('Not a valid JSON file.'),
  notBackup: fixedEnglish('This file is not a Formamorph backup.'),
  damaged: fixedEnglish('This backup file is damaged or incomplete.'),
};

/** A refusal the page words from its problem; the message is the worker's fixed English. */
const backupFileError = (problem: BackupFileProblem): Error =>
  Object.assign(new Error(problemMessages[problem]), { name: problemNames[problem] });

/** The problem a backup read was refused for, or null for any other error. */
export function backupFileProblem(err: unknown): BackupFileProblem | null {
  const name = err instanceof Error ? err.name : undefined;
  return (Object.keys(problemNames) as BackupFileProblem[]).find((problem) => problemNames[problem] === name) ?? null;
}

/** The categories whose records are IndexedDB rows. They alone decide whether the library is empty. */
export const LIBRARY_CATEGORIES = [
  PLAYER_STORES.worlds.backupKey,
  PLAYER_STORES.saves.backupKey,
  PLAYER_STORES.entities.backupKey,
  PLAYER_STORES.dictionaries.backupKey,
  PLAYER_STORES.avatars.backupKey,
  PLAYER_STORES.statTemplates.backupKey,
] as const;
export type LibraryCategory = (typeof LIBRARY_CATEGORIES)[number];

/** The category keys, in a stable display order. */
export const BACKUP_CATEGORIES = [...LIBRARY_CATEGORIES, PLAYER_STORES.mascots.backupKey] as const;
export type BackupCategory = (typeof BACKUP_CATEGORIES)[number];

/** The groups of a backup file: each category, and the images that the Mascots in it reference. */
export const BACKUP_GROUPS = [...BACKUP_CATEGORIES, PLAYER_STORES.mascotImages.backupKey] as const;
export type BackupGroup = (typeof BACKUP_GROUPS)[number];

/** A value of its own for each category. */
export const perCategory = <T>(make: () => T): Record<BackupCategory, T> =>
  Object.fromEntries(BACKUP_CATEGORIES.map((category) => [category, make()])) as Record<BackupCategory, T>;

/** Any stored record carrying a string `id` primary key (every store uses `keyPath: 'id'`). */
export interface IdRecord {
  id: string;
  [key: string]: unknown;
}

/** A human label for a stored record — its `name`, falling back to the raw id. */
export function itemLabel(record: IdRecord): string {
  return typeof record.name === 'string' && record.name ? record.name : record.id;
}

/** Where a record lives, for the checklist's breadcrumb: a save's world. */
export function itemBreadcrumb(group: BackupGroup, record: IdRecord): string[] | undefined {
  if (group !== 'saves') return undefined;
  const state = record.currentState as { worldName?: unknown } | null | undefined;
  return typeof state?.worldName === 'string' && state.worldName ? [state.worldName] : undefined;
}

/** One record in a backup file: where it is, and what the checklist shows for it. */
export interface BackupEntry {
  id: string;
  label: string;
  breadcrumb?: string[];
  /** Byte range of the record in the file. */
  start: number;
  end: number;
  /** Byte range of an Avatar's or a Mascot image's base64 file, inside the record. */
  file?: Span;
  /** The ids of the image files a Mascot references. */
  imageIds?: string[];
  /** Images the record holds, for restore progress. */
  images: number;
  /** Set on a world the player edited or downloaded, so a restore puts it over an unchanged default. */
  playerContent?: true;
  /** Set on an autosave, which a restore counts against Autosaves Kept. */
  autosave?: AutosaveMark;
}

/** A backup file read for restore. Records stay in the file until `readBackupRecord` reads one. */
export interface BackupIndex {
  formamorphBackup: number;
  appVersion: string;
  exportedAt: string;
  /** The backup's JSON, decompressed when the picked file was gzip. */
  file: Blob;
  data: Record<BackupGroup, BackupEntry[]>;
}

/** How one category's records hold images: worlds and entities keep theirs in `data`. */
export interface RecordImages {
  count: (data: object) => number;
  /** Re-encode the record's images per `mode`; `onImage(done)` counts this record's finished images. */
  optimize: (
    codec: ImageCodec,
    record: IdRecord & { data: object },
    mode: OptimizeMode,
    onImage: (done: number) => void,
  ) => Promise<IdRecord>;
}

export const RECORD_IMAGES: Partial<Record<BackupCategory, RecordImages>> = {
  worlds: {
    count: (data) => countWorldImages(data as World),
    optimize: async (codec, record, mode, onImage) => {
      const data = await applyWorldOptimize(codec, record.data as World, mode, onImage);
      // The library card keeps its own copy of the thumbnail.
      return { ...record, data, thumbnail: coverData(data.worldOverview) ?? record.thumbnail };
    },
  },
  entities: {
    count: (data) => embeddedImageFiles(data as Entity).length,
    optimize: async (codec, record, mode, onImage) => {
      let done = 0;
      return { ...record, data: await applyEntityImagesOptimize(codec, record.data as Entity, mode, () => onImage(++done)) };
    },
  },
};

/** The record's `data` when it is an object, the only shape that can hold images or an Avatar's fields. */
export const recordData = (record: IdRecord): object | null =>
  typeof record.data === 'object' && record.data !== null ? record.data : null;

/** Images a backup record holds. */
const countImages = (group: BackupGroup, record: IdRecord): number => {
  const data = recordData(record);
  return data && group !== 'mascotImages' ? (RECORD_IMAGES[group]?.count(data) ?? 0) : 0;
};

const parseSpans = async (file: Blob, ...spans: Span[]): Promise<unknown> => {
  try {
    const texts = await Promise.all(spans.map(({ start, end }) => file.slice(start, end).text()));
    return JSON.parse(texts.join(''));
  } catch {
    throw backupFileError('notJson');
  }
};

/** A record with its file text, if any, cut out. That text can be longer than a string may be. */
const parseRecord = (file: Blob, record: Span, cut: Span | undefined): Promise<unknown> => (cut
  ? parseSpans(file, { start: record.start, end: cut.start }, { start: cut.end, end: record.end })
  : parseSpans(file, record));

/** The JSON of a backup file: a gzip one decompressed, a plain `.json` one as it is. */
async function backupJson(file: Blob): Promise<Blob> {
  if (!(await isGzip(file))) return file;
  const bytes = file.stream();
  try {
    return await gunzip(bytes, 'application/json');
  } catch (err) {
    // Decompression fails with a TypeError; any other error comes from reading the file.
    throw err instanceof TypeError ? backupFileError('damaged') : err;
  }
}

/**
 * Index a backup file, gzip or plain, one record at a time, so no string holds the whole file. Missing
 * groups become `[]`. A record without a string id, an Avatar or an image without a file, and a Mascot that is
 * not the player's own are dropped. Throws on a file that is not a backup.
 */
export async function indexBackup(picked: Blob): Promise<BackupIndex> {
  const file = await backupJson(picked);
  let spans;
  try {
    spans = await scanBackupSpans(file, BACKUP_GROUPS);
  } catch (err) {
    if (err instanceof BackupShapeError) throw backupFileError('notBackup');
    if (err instanceof BackupSyntaxError) throw backupFileError('notJson');
    throw err;
  }
  const header = async (key: string) => (spans.header[key] ? parseSpans(file, spans.header[key]) : undefined);
  const format = await header('formamorphBackup');
  if (typeof format !== 'number' || !spans.hasData) throw backupFileError('notBackup');
  const appVersion = await header('appVersion');
  const exportedAt = await header('exportedAt');

  const data: BackupIndex['data'] = { ...perCategory((): BackupEntry[] => []), mascotImages: [] };
  for (const span of spans.records) {
    const { category } = span;
    const cut = category === 'avatars' || category === 'mascotImages' ? span.file : undefined;
    const record = (await parseRecord(file, span, cut)) as IdRecord | null;
    if (!record || typeof record.id !== 'string') continue;
    if (category === 'avatars' && !(cut && recordData(record))) continue;
    if (category === 'mascotImages' && !cut) continue;
    if (category === 'mascots' && !isCustomMascotRow(record)) continue;
    const autosave = category === 'saves' ? autosaveMark(record as unknown as SaveRecord) : undefined;
    data[category].push({
      id: record.id,
      label: itemLabel(record),
      breadcrumb: itemBreadcrumb(category, record),
      start: span.start,
      end: span.end,
      ...(cut ? { file: cut } : {}),
      ...(category === 'mascots' ? { imageIds: storedRigImageIds(record.rig) } : {}),
      images: countImages(category, record),
      ...(category === 'worlds' && holdsPlayerContent(record as Pick<WorldMetaRecord, 'dirty' | 'downloadedAt'>) ? { playerContent: true } : {}),
      ...(autosave ? { autosave } : {}),
    });
  }
  return {
    formamorphBackup: format,
    // eslint-disable-next-line i18next/no-literal-string -- index data, never shown
    appVersion: typeof appVersion === 'string' ? appVersion : 'unknown',
    exportedAt: typeof exportedAt === 'string' ? exportedAt : '',
    file,
    data,
  };
}

/** The file that a record holds as base64 text. */
async function readBackupFile(index: BackupIndex, { start, end }: Span, type: string): Promise<Blob> {
  try {
    return await blobFromBase64(index.file.slice(start, end), type);
  } catch (err) {
    throw (err as Error).name === 'InvalidCharacterError' ? backupFileError('damaged') : err;
  }
}

/** Read one category record from the file the index came from. */
export async function readBackupRecord(index: BackupIndex, entry: BackupEntry): Promise<IdRecord> {
  const read = (await parseRecord(index.file, entry, entry.file)) as IdRecord;
  if (!entry.file) return read;
  const { [FILE_KEY]: _text, ...record } = read;
  const data = record.data as Omit<VrmData, 'blob'>;
  return { ...record, data: { ...data, blob: await readBackupFile(index, entry.file, data.type) } } as IdRecord;
}

/** Read one image of the `mascotImages` group, as the Mascot image store holds it. */
export async function readBackupMascotImage(index: BackupIndex, entry: BackupEntry & { file: Span }): Promise<IdRecord> {
  const { id, type } = (await parseRecord(index.file, entry, entry.file)) as IdRecord;
  return { id, blob: await readBackupFile(index, entry.file, typeof type === 'string' ? type : '') };
}
