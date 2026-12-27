import { describe, expect, it } from 'vitest';
import { PLAYER_STORES } from '../../electron/playerStores.cjs';
import { cachedConnection, openDatabase } from './idb';
import { CACHE_DATABASES } from './databaseNames';

describe('the database names', () => {
  it('accepts only a listed database name', () => {
    // Never called: the typecheck is the test.
    const opens = () => {
      void openDatabase(PLAYER_STORES.worlds.db, 1, []);
      void openDatabase(CACHE_DATABASES.thumbnails, 1, []);
      // @ts-expect-error -- the name is on neither list
      void openDatabase('FORMAMORPH_NEW_DB', 1, []);
      // @ts-expect-error -- the name is on neither list
      cachedConnection('FORMAMORPH_NEW_DB', 1, []);
    };
    expect(opens).toBeTypeOf('function');
  });

  // The declaration repeats the file's names for the typecheck, so the two must say the same.
  it('declares the names the list holds', () => {
    const declared = {
      worlds: { kind: 'indexedDB', backupKey: 'worlds', mergeKey: 'worlds', db: 'worldsDB', store: 'worlds' },
      saves: { kind: 'indexedDB', backupKey: 'saves', mergeKey: 'saves', db: 'FORMAMORPH_DB', store: 'saveRecords' },
      entities: { kind: 'indexedDB', backupKey: 'entities', mergeKey: 'entities', db: 'entitiesDB', store: 'entities' },
      dictionaries: { kind: 'indexedDB', backupKey: 'dictionaries', mergeKey: 'dictionaries', db: 'dictionariesDB', store: 'dictionaries' },
      avatars: { kind: 'indexedDB', backupKey: 'avatars', mergeKey: 'avatars', db: 'FORMAMORPH_MODELS_DB', store: 'models' },
      statTemplates: { kind: 'indexedDB', backupKey: 'statTemplates', mergeKey: 'statTemplates', db: 'statTemplatesDB', store: 'templates' },
      mascots: { kind: 'localStorage', backupKey: 'mascots', mergeKey: 'mascots', key: 'FORMAMORPH_helpSettings' },
      mascotImages: { kind: 'indexedDB', backupKey: 'mascotImages', mergeKey: 'mascotImages', db: 'FORMAMORPH_MASCOT_DB', store: 'images' },
    } satisfies typeof PLAYER_STORES;
    expect(PLAYER_STORES).toEqual(declared);
  });
});
