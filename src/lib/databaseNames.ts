/**
 * Every IndexedDB database the app opens. A database that holds player data is a Player Store
 * (`electron/playerStores.cjs`); a database the app can fill again is a cache, listed here.
 */
import type { PLAYER_STORES } from '../../electron/playerStores.cjs';

/* eslint-disable no-restricted-syntax -- IndexedDB database names */
export const CACHE_DATABASES = {
  catalog: 'FORMAMORPH_CATALOG_DB',
  embeddings: 'FORMAMORPH_EMBEDDINGS_DB',
  listingDetails: 'FORMAMORPH_LISTING_DETAILS_DB',
  remoteImages: 'FORMAMORPH_REMOTE_IMAGES_DB',
  supporterContent: 'FormamorphSupporterContent',
  thumbnails: 'FORMAMORPH_THUMBS_DB',
} as const;
/* eslint-enable no-restricted-syntax */

export type DatabaseName =
  | Extract<(typeof PLAYER_STORES)[keyof typeof PLAYER_STORES], { kind: 'indexedDB' }>['db']
  | (typeof CACHE_DATABASES)[keyof typeof CACHE_DATABASES];
