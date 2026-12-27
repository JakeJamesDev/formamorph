// The Player Stores: each kind of player data on the device. Backup & Restore, the AppData merge and its desktop
// reader take their stores from here. CommonJS so the app, its workers and the main process share one file.
// A database the app can fill again goes in src/lib/databaseNames.ts instead. Declare each entry in the .d.cts too.

/* eslint-disable no-restricted-syntax -- storage kinds, store keys, and IndexedDB database and store names */
const PLAYER_STORES = {
  worlds: { kind: 'indexedDB', backupKey: 'worlds', mergeKey: 'worlds', db: 'worldsDB', store: 'worlds' },
  saves: { kind: 'indexedDB', backupKey: 'saves', mergeKey: 'saves', db: 'FORMAMORPH_DB', store: 'saveRecords' },
  entities: { kind: 'indexedDB', backupKey: 'entities', mergeKey: 'entities', db: 'entitiesDB', store: 'entities' },
  dictionaries: { kind: 'indexedDB', backupKey: 'dictionaries', mergeKey: 'dictionaries', db: 'dictionariesDB', store: 'dictionaries' },
  avatars: { kind: 'indexedDB', backupKey: 'avatars', mergeKey: 'avatars', db: 'FORMAMORPH_MODELS_DB', store: 'models' },
  statTemplates: { kind: 'indexedDB', backupKey: 'statTemplates', mergeKey: 'statTemplates', db: 'statTemplatesDB', store: 'templates' },
  mascots: { kind: 'localStorage', backupKey: 'mascots', mergeKey: 'mascots', key: 'FORMAMORPH_helpSettings' },
  mascotImages: { kind: 'indexedDB', backupKey: 'mascotImages', mergeKey: 'mascotImages', db: 'FORMAMORPH_MASCOT_DB', store: 'images' },
};
/* eslint-enable no-restricted-syntax */

module.exports = { PLAYER_STORES };
