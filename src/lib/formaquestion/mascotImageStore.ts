/**
 * The player's Mascot images, as blobs by id in their own IndexedDB database. Not a cache: nothing drops an
 * image but a delete or a clear. The rig in the help settings holds the ids; bundled images never enter it.
 */
import { cachedConnection, clearStore, promisifyRequest, transactionDone } from '@/lib/idb';
import { randomUUID } from '@/lib/uuid';
import { PLAYER_STORES } from '../../../electron/playerStores.cjs';

const DB_NAME = PLAYER_STORES.mascotImages.db;
const STORE_NAME = PLAYER_STORES.mascotImages.store;
const DB_VERSION = 1;

interface MascotImageRecord {
  id: string;
  blob: Blob;
}

// eslint-disable-next-line i18next/no-literal-string -- database store names
const openDB = cachedConnection(DB_NAME, DB_VERSION, [{ name: STORE_NAME, keyPath: 'id' }]);

const objectStore = async (mode: IDBTransactionMode): Promise<IDBObjectStore> =>
  (await openDB()).transaction([STORE_NAME], mode).objectStore(STORE_NAME);

/** Stores one image and returns its new id. */
export async function addMascotImage(blob: Blob): Promise<string> {
  const record: MascotImageRecord = { id: randomUUID(), blob };
  await promisifyRequest((await objectStore('readwrite')).put(record));
  return record.id;
}

/** One image's blob, or null when the store has no image with that id. */
export async function getMascotImage(id: string): Promise<Blob | null> {
  const record = await promisifyRequest<MascotImageRecord | undefined>((await objectStore('readonly')).get(id));
  return record?.blob ?? null;
}

/** Stores one image under a given id. */
export async function putMascotImage(id: string, blob: Blob): Promise<void> {
  const record: MascotImageRecord = { id, blob };
  const store = await objectStore('readwrite');
  const done = transactionDone(store.transaction);
  store.put(record);
  await done;
}

/** The id of every stored image. */
export async function listMascotImageIds(): Promise<string[]> {
  return (await promisifyRequest<IDBValidKey[]>((await objectStore('readonly')).getAllKeys())).map(String);
}

/** Removes one image. A missing id is not an error. */
export async function deleteMascotImage(id: string): Promise<void> {
  await promisifyRequest((await objectStore('readwrite')).delete(id));
}

/** Removes every image. */
export async function clearMascotImages(): Promise<void> {
  await clearStore(await openDB(), STORE_NAME);
}
