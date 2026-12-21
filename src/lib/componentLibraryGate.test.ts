// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { libraryItems } from './librarySources';
import { NEWER_CONTENT_ERROR, READABLE_FORMATS } from './contentFormat';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import EntityStorageService from '@/services/EntityStorageService';
import { STORE_TARGETS } from './backupRestore';
import type { IdRecord } from './backupIndex';
import type { Dictionary, Entity } from '@/types';

vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => null } }));

const NEWER_ENTITY = READABLE_FORMATS.entity + 1;
const NEWER_DICTIONARY = READABLE_FORMATS.dictionary + 1;

/** Content a newer app stored, stamp and all. */
const newerEntity = { id: 'n', name: 'Wren', playerDescription: 'Keeps the light.', tags: ['coast'], persona: true, format: NEWER_ENTITY } as unknown as Entity;
const newerBook = { id: 'n', name: 'Lore', description: 'Fen lore.', tags: ['fen'], entries: [], format: NEWER_DICTIONARY } as unknown as Dictionary;

/** Write `record` as a backup restore or profile merge does: as it is, stamp included. */
async function restore(category: 'entities' | 'dictionaries', record: IdRecord): Promise<void> {
  const db = await STORE_TARGETS[category].open();
  try {
    await STORE_TARGETS[category].write(db, [record]);
  } finally {
    db.close();
  }
}

beforeEach(async () => {
  for (const row of await EntityStorageService.getEntityMetadata()) await EntityStorageService.deleteEntity(row.id);
  for (const row of await DictionaryStorageService.getDictionaryMetadata()) await DictionaryStorageService.deleteDictionary(row.id);
});

describe('an entity in a newer format already in the library', () => {
  beforeEach(async () => {
    await restore('entities', { id: 'n', name: 'Wren', data: newerEntity, sourceId: 'listing-1', downloadedAt: 'T1', dirty: true });
  });

  it('lists as a locked row that keeps its record fields and nothing read from content', async () => {
    const [row] = await EntityStorageService.getEntityMetadata();
    expect(row).toMatchObject({ id: 'n', name: 'Wren', sourceId: 'listing-1', downloadedAt: 'T1', dirty: true, lockedFormat: NEWER_ENTITY });
    expect(row.description).toBeUndefined();
    expect(row.tags).toBeUndefined();
    expect(row.persona).toBeUndefined();
  });

  it('cannot open', async () => {
    await expect(EntityStorageService.getEntityData('n')).rejects.toMatchObject({ name: NEWER_CONTENT_ERROR, kind: 'entity', format: NEWER_ENTITY });
  });

  it('can be deleted', async () => {
    await EntityStorageService.deleteEntity('n');
    expect(await EntityStorageService.getEntityMetadata()).toEqual([]);
  });

  it('stays out of the pickers', async () => {
    await EntityStorageService.storeEntity({ id: 'r', name: 'Sedge', data: { id: 'r', name: 'Sedge' } });
    expect((await libraryItems('entity')).map((item) => item.id)).toEqual(['r']);
  });
});

describe('a dictionary in a newer format already in the library', () => {
  beforeEach(async () => {
    await restore('dictionaries', { id: 'n', name: 'Lore', data: newerBook, sourceId: 'listing-1' });
  });

  it('lists as a locked row with nothing read from content', async () => {
    const [row] = await DictionaryStorageService.getDictionaryMetadata();
    expect(row).toMatchObject({ id: 'n', name: 'Lore', sourceId: 'listing-1', entryCount: 0, tags: [], lockedFormat: NEWER_DICTIONARY });
    expect(row.description).toBeUndefined();
  });

  it('cannot open, and stays out of the pickers', async () => {
    await expect(DictionaryStorageService.getDictionaryData('n')).rejects.toMatchObject({ name: NEWER_CONTENT_ERROR, kind: 'dictionary' });
    expect(await libraryItems('dictionary')).toEqual([]);
  });
});
