import { i18n } from '@/i18n/instance';
import { randomUUID } from "@/lib/uuid";
import type { Dictionary, DictionaryEntry, Placeholder, LibraryDetails } from '@/types';
import { WrittenImportError } from './writtenImportError';
import { backupFileMessage, isBackupFile } from './backupFileKind';
import { assertReadable, stampFields } from './contentFormat';
import { WORLD_FILE_KIND, SAVE_FILE_KIND, migrateLibraryDictionary } from './version';
import { importLorebook } from './lorebookImport';
import { decodeBase64Utf8, readPngTextChunks } from './sdMetadata';
import { emptyImportReport, type ImportReport } from './importReport';
import type { WorldAssociation } from './compatibleWorlds';
import type { ComponentFileLinks, ComponentFileSource } from './componentFileLinks';
import { chipTexts } from './linkedContent';
import { carriedPlaceholders, sharedPlaceholdersUsed } from './placeholderHomes';
import { portablePlaceholders } from './placeholderGroups';

/** Discriminator identifying a standalone one-book dictionary file (vs. a world or save file). */
// eslint-disable-next-line no-restricted-syntax -- file kind id
export const DICTIONARY_FILE_KIND = 'dictionary' as const;

/** The standalone export shape for a single book. */
export interface DictionaryFile {
  formamorphKind: typeof DICTIONARY_FILE_KIND;
  format: number;
  appVersion: string;
  name: string;
  author?: string;
  description?: string;
  enabled?: boolean;
  /** Listing tags, as the catalog filters on. */
  tags?: string[];
  /** Cover art, inline. Absent when the book has none, which is what keeps a text-only book text-sized. */
  thumbnail?: string;
  entries: DictionaryEntry[];
  /** The book's own placeholders, as they are (see lib/placeholders). A file with no
   *  `sharedPlaceholders` carries everything its entries use here, and reads it all as owned. */
  placeholders?: Placeholder[];
  /** The shared placeholders the book's entries and its own reach, so they resolve after import. */
  sharedPlaceholders?: Placeholder[];
  /** Where this book came from, so an importer can reconnect it (see lib/componentFileLinks). */
  source?: ComponentFileSource;
  /** The worlds this book is offered for, by listing id. Never the worlds themselves. */
  associations?: WorldAssociation[];
}

/** Serialize one book to the standalone file shape, stamped with the format its shape needs. `available` is the
 *  placeholder pool to resolve the book's used chips from — the world's combined list, or the book's own
 *  carried pool. `links` is what the file says about its source and the worlds it suits; a file written
 *  without it says nothing about either. */
export function buildDictionaryFile(
  book: Dictionary,
  available: Placeholder[] = carriedPlaceholders(book),
  links: ComponentFileLinks = {},
  libraryDetails?: LibraryDetails,
): DictionaryFile {
  // Folders are the world's: a def leaves its folder reference behind.
  const owned = portablePlaceholders(book.placeholders ?? []);
  const shared = portablePlaceholders(sharedPlaceholdersUsed(chipTexts(book), owned, available));
  const body = {
    name: book.name,
    ...(libraryDetails?.author ? { author: libraryDetails.author } : {}),
    ...(book.description ? { description: book.description } : {}),
    ...(book.enabled === false ? { enabled: false } : {}),
    ...(book.tags?.length ? { tags: book.tags } : {}),
    ...(book.thumbnail ? { thumbnail: book.thumbnail } : {}),
    entries: book.entries,
    ...(owned.length ? { placeholders: owned } : {}),
    ...(shared.length ? { sharedPlaceholders: shared } : {}),
    ...(links.source ? { source: links.source } : {}),
    ...(links.associations?.length ? { associations: links.associations } : {}),
  };
  return { ...stampFields(DICTIONARY_FILE_KIND, body), ...body };
}

/**
 * Parse a standalone dictionary file into a NEW book. The discriminator rejects world files (they have
 * `worldOverview` and no `formamorphKind`) and save files (`currentState`/`stateHistory`) with a clear
 * error. The book id and every entry id are regenerated so an import never collides with or overwrites
 * existing content — safe to import the same file twice. Entries exported before keywords became arrays
 * are migrated on the way in.
 */
export function parseDictionaryFile(raw: unknown): Dictionary {
  if (!raw || typeof raw !== 'object') throw new WrittenImportError(i18n.t(($) => $.game.dictionaryFile.notValid));
  const obj = raw as Record<string, unknown>;
  if (obj.formamorphKind !== DICTIONARY_FILE_KIND) {
    throw new WrittenImportError(i18n.t(($) => $.game.dictionaryFile.notDictionary));
  }
  assertReadable('dictionary', raw);
  // Fresh ids first: they also make each entry a record for the entry-key step.
  const withFreshIds = Array.isArray(obj.entries) ? (obj.entries as DictionaryEntry[]).map((e) => ({ ...e, id: randomUUID() })) : [];
  const { entries, placeholders, sharedPlaceholders } = migrateLibraryDictionary<Record<string, unknown>>({ ...obj, entries: withFreshIds });
  const tags = Array.isArray(obj.tags)
    ? (obj.tags as unknown[]).filter((t): t is string => typeof t === 'string' && !!t.trim())
    : [];
  return {
    id: randomUUID(),
    name: typeof obj.name === 'string' && obj.name ? obj.name : i18n.t(($) => $.game.dictionaryFile.importedName),
    ...(typeof obj.description === 'string' && obj.description ? { description: obj.description } : {}),
    ...(obj.enabled === false ? { enabled: false } : {}),
    ...(tags.length ? { tags } : {}),
    ...(typeof obj.thumbnail === 'string' && obj.thumbnail ? { thumbnail: obj.thumbnail } : {}),
    entries: entries as DictionaryEntry[],
    // Carried placeholders ride along: the owned ones stay the book's when it is added to a world, the shared
    // merge into the world's list (see `adoptBookPlaceholders`).
    ...(Array.isArray(obj.placeholders) ? { placeholders: placeholders as Placeholder[] } : {}),
    ...(Array.isArray(obj.sharedPlaceholders) ? { sharedPlaceholders: sharedPlaceholders as Placeholder[] } : {}),
  };
}

/** The lorebook JSON a NovelAI PNG holds in its `naidata` text chunk. */
function readNovelAiPng(bytes: Uint8Array): unknown {
  const data = readPngTextChunks(bytes).get('naidata');
  if (data) {
    try {
      return JSON.parse(decodeBase64Utf8(data));
    } catch {
      // Damaged data gets the same cause as no data.
    }
  }
  throw new WrittenImportError(i18n.t(($) => $.game.dictionaryFile.noNovelAiLorebook));
}

/** The unparsed content of a picked dictionary file: its JSON text, or the lorebook inside a PNG. */
export async function readDictionaryImportRaw(
  file: File, parseJson: (text: string) => unknown = JSON.parse,
): Promise<unknown> {
  if (/\.png$/i.test(file.name)) return readNovelAiPng(new Uint8Array(await file.arrayBuffer()));
  return parseJson(await file.text());
}

/**
 * Parse any importable dictionary file into a book and what its import could not keep: our native format,
 * or a foreign lorebook (SillyTavern, a card's `character_book`, Agnai, NovelAI or RisuAI) via `importLorebook`.
 * `fallbackName` (e.g. the uploaded file's name) titles lorebooks that carry no internal name. Throws a
 * targeted message for a world/save file and a generic one for anything unrecognized.
 */
export function parseDictionaryImport(raw: unknown, fallbackName?: string): { book: Dictionary; report: ImportReport } {
  if (raw && typeof raw === 'object') {
    const kind = (raw as Record<string, unknown>).formamorphKind;
    if (kind === DICTIONARY_FILE_KIND) return { book: parseDictionaryFile(raw), report: emptyImportReport() };
    if (kind === WORLD_FILE_KIND) throw new WrittenImportError(i18n.t(($) => $.game.dictionaryFile.worldFile));
    if (kind === SAVE_FILE_KIND) throw new WrittenImportError(i18n.t(($) => $.game.dictionaryFile.saveFile));
    if (isBackupFile(raw)) throw new WrittenImportError(backupFileMessage());
  }
  const lorebook = importLorebook(raw, { fallbackName });
  if (lorebook) return lorebook;
  throw new WrittenImportError(i18n.t(($) => $.game.dictionaryFile.notRecognized));
}
