/**
 * Local cache of the full workshop world catalog (light metadata only — no content, no base64
 * images), in its own IndexedDB database. Lets the community browser render, search, sort, and
 * paginate entirely client-side instead of a server round-trip per page. The catalog is small
 * (~600 records × ~700 B) and the server returns all of it in one `?limit=1000` request, so we
 * refresh by replacing the whole set (which also reconciles new/updated/removed worlds + counts).
 */
import { cachedConnection, clearStore, promisifyRequest, transactionDone } from './idb';
import { CACHE_DATABASES } from './databaseNames';

const DB_NAME = CACHE_DATABASES.catalog;
/* eslint-disable no-restricted-syntax -- IndexedDB store and key names */
const STORE_NAME = 'worlds';
const META_STORE = 'meta';
const TAG_KEY = 'etag';
/* eslint-enable no-restricted-syntax */
const ANONYMOUS_LIKES_KEY = 'anonymousLikes';
const DB_VERSION = 2;

// A catalog record is exactly a server list entry; kept loose since fields come straight from the API.
export type CatalogWorld = Record<string, unknown> & { id: string };

/**
 * The freshness tag the server answered the stored catalog with, and who it was fetched for. The
 * server's tag varies by reader — liked marks and quarantined listings are the reader's own — so a
 * tag is only worth sending back while the same reader is asking. A guest is a reader too: their
 * hearts are their Install's, so the Install is part of who this is.
 */
export interface CatalogTag {
  tag: string;
  reader: string;
}

interface TagRecord extends CatalogTag {
  key: string;
}

interface FlagRecord {
  key: string;
  value: boolean;
}

const openDB = cachedConnection(DB_NAME, DB_VERSION, [
  // eslint-disable-next-line i18next/no-literal-string -- IndexedDB key path
  { name: STORE_NAME, keyPath: 'id' },
  // eslint-disable-next-line i18next/no-literal-string -- IndexedDB key path
  { name: META_STORE, keyPath: 'key' },
]);

/** All cached worlds (empty array if nothing cached yet). */
export const getCatalog = async (): Promise<CatalogWorld[]> => {
  const db = await openDB();
  const records = await promisifyRequest<CatalogWorld[]>(
    db.transaction([STORE_NAME], 'readonly').objectStore(STORE_NAME).getAll(),
  );
  return records ?? [];
};

/** The tag the stored catalog was fetched with, or null when there is none to send back. */
export const getCatalogTag = async (): Promise<CatalogTag | null> => {
  const db = await openDB();
  const record = await promisifyRequest<TagRecord>(
    db.transaction([META_STORE], 'readonly').objectStore(META_STORE).get(TAG_KEY),
  );
  return record ? { tag: record.tag, reader: record.reader } : null;
};

/**
 * Whether the server this catalog came from takes a like from somebody who is not signed in.
 *
 * Kept beside the rows because that is where it was learned: the catalog response carries it, and the
 * heart has to decide what it is before a refresh lands. Nothing cached reads as off, which is what an
 * older server answers anyway.
 */
export const getCatalogAnonymousLikes = async (): Promise<boolean> => {
  const db = await openDB();
  const record = await promisifyRequest<FlagRecord>(
    db.transaction([META_STORE], 'readonly').objectStore(META_STORE).get(ANONYMOUS_LIKES_KEY),
  );
  return record?.value === true;
};

/**
 * Replace the entire cached catalog with a fresh server snapshot, and its tag with `tag`. Rows and
 * tag move together in one transaction, so a stored tag never describes a snapshot that is not there.
 * Replacing without a tag drops the old one: rows the server did not answer with have no freshness
 * to claim.
 *
 * `anonymousLikes` is the server setting the snapshot was read under. Omitted, the stored one stands.
 */
export const replaceCatalog = async (
  worlds: CatalogWorld[],
  tag?: CatalogTag | null,
  anonymousLikes?: boolean,
): Promise<void> => {
  const db = await openDB();
  const tx = db.transaction([STORE_NAME, META_STORE], 'readwrite');
  const done = transactionDone(tx);
  const store = tx.objectStore(STORE_NAME);
  store.clear();
  worlds.forEach((w) => { if (w && w.id) store.put(w); });
  const meta = tx.objectStore(META_STORE);
  if (tag) meta.put({ key: TAG_KEY, tag: tag.tag, reader: tag.reader } satisfies TagRecord);
  else meta.delete(TAG_KEY);
  if (anonymousLikes !== undefined) {
    meta.put({ key: ANONYMOUS_LIKES_KEY, value: anonymousLikes } satisfies FlagRecord);
  }
  return done;
};

/** Empty the cached catalog and forget its tag. */
export const clearCatalog = async (): Promise<void> => {
  const db = await openDB();
  await Promise.all([clearStore(db, STORE_NAME), clearStore(db, META_STORE)]);
};
