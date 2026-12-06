import { LibraryStore, lockedRecordRow, type StoredRecord } from './LibraryStore';
import { assertReadable, gateContent, withStoredFormat } from '@/lib/contentFormat';
import { withoutStamp } from '@/lib/contentStamp';
import { migrateCarriedPlaceholders, migrateEntryKeys } from '@/lib/version';
import { carriedPlaceholders } from '@/lib/placeholderHomes';
import { describePlaceholders } from '@/lib/placeholders';
import { dictionaryPlacementLetters, EMPTY_LETTERS, labelPlaceholders } from '@/lib/placementLetters';
import type { Dictionary, DictionaryMetadata } from '@/types';

/** A locally-stored dictionary ("book") plus its library timestamps, and (via `StoredRecord`) the
 *  community-link fields so a dictionary can be published to and downloaded from the community server. */
export type StoredDictionaryRecord = StoredRecord<Dictionary>;

/** Singleton owning the local dictionary library (IndexedDB `dictionariesDB`/`dictionaries`). The CRUD lives
 *  in `LibraryStore`; this names the operations in dictionary terms. Default-exported as one shared instance. */
class DictionaryStorageService {
  private readonly store = new LibraryStore<Dictionary, DictionaryMetadata>({
    dbName: 'dictionariesDB',
    // eslint-disable-next-line i18next/no-literal-string -- an IndexedDB store name
    storeName: 'dictionaries',
    // eslint-disable-next-line i18next/no-literal-string -- the display noun of developer error messages
    noun: 'Dictionary',
    stamp: (data) => withStoredFormat('dictionary', data),
    isValid: (dictionary) => Array.isArray(dictionary.entries),
    toMetadata: (record) => {
      const verdict = gateContent('dictionary', record.data ?? {});
      if (!verdict.readable) return { ...lockedRecordRow(record, verdict.format), entryCount: 0, tags: [] };
      // Display-only chip rendering: a library card has no world or rolls behind it, so the book's own
      // carried defs are all there is — same treatment its community listing gets. The name goes through
      // it too, so the library grid and the add picker never print a token.
      const placeholders = carriedPlaceholders({
        placeholders: migrateCarriedPlaceholders(record.data?.placeholders),
        sharedPlaceholders: migrateCarriedPlaceholders(record.data?.sharedPlaceholders),
      });
      return {
        id: record.id,
        author: record.libraryDetails?.author,
        libraryDetails: record.libraryDetails,
        name: labelPlaceholders(record.name, placeholders, { letters: record.data ? dictionaryPlacementLetters(record.data) : EMPTY_LETTERS }),
        description: describePlaceholders(record.data?.description ?? '', placeholders) || undefined,
        thumbnail: record.data?.thumbnail ?? undefined,
        entryCount: record.data?.entries?.length ?? 0,
        tags: record.data?.tags ?? [],
        ...(record.supporterCopy ? { supporterCopy: record.supporterCopy } : {}),
        createdAt: record.createdAt,
        lastAccessed: record.lastAccessed,
        // The community link travels with the metadata: the library grid never shows it, but the download
        // flow reads these to tell a fresh listing from one you already hold (see lib/downloadState).
        sourceId: record.sourceId,
        dirty: record.dirty,
        editedAt: record.editedAt,
        downloadedAt: record.downloadedAt,
        sourceUpdatedAt: record.sourceUpdatedAt,
        sourceAuthorId: record.sourceAuthorId,
        sourceAuthorName: record.sourceAuthorName,
      };
    },
  });

  /** Open the IndexedDB connection (idempotent). */
  initialize() {
    return this.store.initialize();
  }

  /** List stored dictionaries as lightweight metadata (no entries), for the library grid. */
  getDictionaryMetadata(options?: { includeHidden?: boolean }): Promise<DictionaryMetadata[]> {
    return this.store.getMetadata(options);
  }

  /**
   * Load one dictionary's full book (with entries); rejects if missing or malformed. Library books never pass
   * through `migrateWorld`, so the keyword-array migration is applied here — the single read boundary every
   * caller (editor, add-to-world, selection) goes through.
   */
  async getDictionaryData(id: string): Promise<Dictionary> {
    // Stored data is untyped JSON; the gate has refused any shape this app cannot read.
    const book = withoutStamp(assertReadable('dictionary', await this.store.getData(id))) as unknown as Dictionary;
    return {
      ...book,
      entries: (book.entries ?? []).map(migrateEntryKeys),
      ...(book.placeholders ? { placeholders: migrateCarriedPlaceholders(book.placeholders) } : {}),
      ...(book.sharedPlaceholders ? { sharedPlaceholders: migrateCarriedPlaceholders(book.sharedPlaceholders) } : {}),
    };
  }

  /** Upsert a dictionary by `id`; `createdAt` is sticky (stamped once), `lastAccessed` bumped each store. */
  storeDictionary(dictionary: StoredDictionaryRecord): Promise<void> {
    return this.store.store(dictionary);
  }

  /** Remove a dictionary from the library by `id`. */
  deleteDictionary(id: string): Promise<void> {
    return this.store.delete(id);
  }
}

export default new DictionaryStorageService();
