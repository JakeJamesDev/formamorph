import { LibraryStore, lockedRecordRow, type GuardedRecord, type StoredRecord, type WriteGuard } from './LibraryStore';
import { assertReadable, gateContent, withStoredFormat } from '@/lib/contentFormat';
import { withoutStamp } from '@/lib/contentStamp';
import { entityPicture } from '@/lib/entityLook';
import { describePlaceholders } from '@/lib/placeholders';
import { EMPTY_LETTERS, entityPlacementLetters, labelPlaceholders } from '@/lib/placementLetters';
import { migrateCarriedPlaceholders, migrateLibraryEntity } from '@/lib/version';
import { carriedPlaceholders } from '@/lib/placeholderHomes';
import type { Entity, EntityMetadata } from '@/types';
import { PLAYER_STORES } from '../../electron/playerStores.cjs';

/** A locally-stored character ("entity") plus its library timestamps, and (via `StoredRecord`) the
 *  community-link fields so a character can be published to and downloaded from the community server. */
export type StoredEntityRecord = StoredRecord<Entity>;

/** Singleton owning the local character library (IndexedDB `entitiesDB`/`entities`). The CRUD lives in
 *  `LibraryStore`; this names the operations in character terms. Default-exported as one shared instance. */
class EntityStorageService {
  private readonly listeners = new Set<(id: string) => void>();
  private readonly store = new LibraryStore<Entity, EntityMetadata>({
    dbName: PLAYER_STORES.entities.db,
    storeName: PLAYER_STORES.entities.store,
    // eslint-disable-next-line i18next/no-literal-string -- the display noun of developer error messages
    noun: 'Entity',
    stamp: (data) => withStoredFormat('entity', data),
    // Library cards have no world or playthrough behind them, so chips render display-only against the
    // defs the standalone character carries — same treatment its community listing gets. The name goes
    // through it too: a card titled with a chip would otherwise read as a raw placement id. Converted once
    // per record, since both fields read the same defs and the whole library runs this on every render.
    toMetadata: (record) => {
      const verdict = gateContent('entity', record.data ?? {});
      if (!verdict.readable) return lockedRecordRow(record, verdict.format);
      const placeholders = carriedPlaceholders({
        placeholders: migrateCarriedPlaceholders(record.data?.placeholders),
        sharedPlaceholders: migrateCarriedPlaceholders(record.data?.sharedPlaceholders),
      });
      return {
        id: record.id,
        name: labelPlaceholders(record.name, placeholders, { letters: record.data ? entityPlacementLetters(record.data) : EMPTY_LETTERS }),
        description: describePlaceholders(record.data?.playerDescription ?? '', placeholders) || undefined,
        image: entityPicture(record.data),
        tags: record.libraryDetails?.tags ?? record.data?.tags ?? [],
        author: record.libraryDetails?.author,
        libraryDetails: record.libraryDetails,
        ...(record.data?.persona ? { persona: true } : {}),
        ...(record.supporterCopy ? { supporterCopy: record.supporterCopy } : {}),
        ...(record.data?.vrmPick?.kind === 'library' ? { vrmLibraryId: record.data.vrmPick.id } : {}),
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

  /** List stored characters as grid metadata; `image` is the portrait so the grid can render it. */
  getEntityMetadata(options?: { includeHidden?: boolean }): Promise<EntityMetadata[]> {
    return this.store.getMetadata(options);
  }

  /** Whether the library holds at least one entity. */
  async hasEntities(): Promise<boolean> {
    return (await this.store.count()) > 0;
  }

  /** Load one character's full entity, through the Library entity migration; rejects if missing. The single read
   *  boundary the editor and add-to-world both go through. */
  async getEntityData(id: string): Promise<Entity> {
    // Stored data is untyped JSON; the gate has refused any shape this app cannot read.
    return migrateLibraryEntity(withoutStamp(assertReadable('entity', await this.store.getData(id)))) as unknown as Entity;
  }

  /** Upsert a character by `id`; `createdAt` is sticky (stamped once), `lastAccessed` bumped each store. */
  async storeEntity(entity: StoredEntityRecord): Promise<void> {
    await this.store.store(entity);
    this.notify(entity.id);
  }

  /** {@link storeEntity}, only while `guard` holds. Returns whether it was written. */
  async storeEntityIf(entity: GuardedRecord<Entity>, guard: WriteGuard): Promise<boolean> {
    const written = await this.store.storeIf(entity, guard);
    if (written) this.notify(entity.id);
    return written;
  }

  /** Remove a character from the library by `id`. */
  async deleteEntity(id: string): Promise<void> {
    await this.store.delete(id);
    this.notify(id);
  }

  /** Call `listener` with the id of each entity stored or deleted. Returns the unsubscribe. */
  subscribe(listener: (id: string) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private notify(id: string) {
    for (const listener of this.listeners) listener(id);
  }
}

export default new EntityStorageService();
