/** The names of a store in the backup file and in the AppData merge. */
interface StoreKeys<Key extends string> {
  readonly backupKey: Key;
  readonly mergeKey: Key;
}

interface IndexedDbStore<Db extends string, Store extends string, Key extends string> extends StoreKeys<Key> {
  readonly kind: 'indexedDB';
  readonly db: Db;
  readonly store: Store;
}

/** A store inside one `localStorage` value, which holds other settings too. */
interface LocalStorageStore<StorageKey extends string, Key extends string> extends StoreKeys<Key> {
  readonly kind: 'localStorage';
  readonly key: StorageKey;
}

/** Each Player Store. The names are literal types, so the database-open helper can accept only listed ones. */
export const PLAYER_STORES: {
  readonly worlds: IndexedDbStore<'worldsDB', 'worlds', 'worlds'>;
  readonly saves: IndexedDbStore<'FORMAMORPH_DB', 'saveRecords', 'saves'>;
  readonly entities: IndexedDbStore<'entitiesDB', 'entities', 'entities'>;
  readonly dictionaries: IndexedDbStore<'dictionariesDB', 'dictionaries', 'dictionaries'>;
  readonly avatars: IndexedDbStore<'FORMAMORPH_MODELS_DB', 'models', 'avatars'>;
  readonly statTemplates: IndexedDbStore<'statTemplatesDB', 'templates', 'statTemplates'>;
  readonly mascots: LocalStorageStore<'FORMAMORPH_helpSettings', 'mascots'>;
  readonly mascotImages: IndexedDbStore<'FORMAMORPH_MASCOT_DB', 'images', 'mascotImages'>;
};
