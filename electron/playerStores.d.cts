interface IndexedDbStore<Db extends string, Store extends string, Merge extends string> {
  readonly kind: 'indexedDB';
  readonly mergeKey: Merge;
  readonly db: Db;
  readonly store: Store;
}

/** A store that Backup & Restore holds too, under `backupKey` in the backup file. */
type BackedUpStore<Db extends string, Store extends string, Key extends string> =
  IndexedDbStore<Db, Store, Key> & { readonly backupKey: Key };

/** Each Player Store. The names are literal types, so the database-open helper can accept only listed ones. */
export const PLAYER_STORES: {
  readonly worlds: BackedUpStore<'worldsDB', 'worlds', 'worlds'>;
  readonly saves: BackedUpStore<'FORMAMORPH_DB', 'saveRecords', 'saves'>;
  readonly entities: BackedUpStore<'entitiesDB', 'entities', 'entities'>;
  readonly dictionaries: BackedUpStore<'dictionariesDB', 'dictionaries', 'dictionaries'>;
  readonly avatars: BackedUpStore<'FORMAMORPH_MODELS_DB', 'models', 'avatars'>;
  readonly statTemplates: IndexedDbStore<'statTemplatesDB', 'templates', 'statTemplates'>;
  readonly mascotImages: IndexedDbStore<'FORMAMORPH_MASCOT_DB', 'images', 'mascotImages'>;
};
