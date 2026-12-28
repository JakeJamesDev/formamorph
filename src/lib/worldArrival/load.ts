import { loadMediaHashes, NO_MEDIA_HASHES } from '@/lib/libraryMedia';
import { kindOf } from '@/lib/librarySources';
import { loadLibraryVrms, storeHashes } from '@/lib/libraryVrm';
import type { LinkableContent } from '@/lib/linkedContent';
import { libraryPickIds } from '@/lib/vrmPickMatch';
import ModelStorageService from '@/services/ModelStorageService';
import type { Entity } from '@/types';
import type { ArrivalReads, ArrivalStores } from './types';

/** What placing library Avatars needs. */
export type AvatarReads = Pick<ArrivalReads, 'vrms' | 'vrmHashes'>;

type ArrivalPart = 'avatar' | 'media';

/** A read Load could not finish. `part` says which files, for the caller's notice. */
export class ArrivalReadError extends Error {
  readonly part: ArrivalPart;

  constructor(part: ArrivalPart, cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
    this.part = part;
  }
}

export const failedAs = (part: ArrivalPart) => (error: unknown): never => { throw new ArrivalReadError(part, error); };

/** Fail when the library holds one of `ids`. It skips a record whose file it can't read, as if the record were gone. */
async function refuseUnread(ids: readonly string[]) {
  if (!ids.length) return;
  const library = await ModelStorageService.getModelMetadata({ includeHidden: true });
  const unread = library.find((avatar) => ids.includes(avatar.id));
  if (unread) throw new Error(`Could not read Avatar ${unread.id}`);
}

/** Read the library Avatars `ids` name, and hash the ones the world's store already holds. Writes nothing. An Avatar
 *  the library does not hold is absent from the result. */
export async function loadAvatars(ids: readonly string[], stores: ArrivalStores | undefined): Promise<AvatarReads> {
  if (!ids.length) return { vrms: new Map(), vrmHashes: new Map() };
  try {
    const [vrms, vrmHashes] = await Promise.all([loadLibraryVrms(ids), storeHashes(stores?.vrmStore)]);
    await refuseUnread(ids.filter((id) => !vrms.has(id)));
    return { vrms, vrmHashes };
  } catch (error) {
    return failedAs('avatar')(error);
  }
}

/** Read and hash what placing `items` into a world with these stores needs. Writes nothing. */
export async function loadArrivals(items: readonly LinkableContent[], stores: ArrivalStores | undefined): Promise<ArrivalReads> {
  const entities = items.filter((item): item is Entity => kindOf(item) === 'entity');
  const avatars = await loadAvatars(libraryPickIds(entities), stores);
  // Hashed with or without a list: the world can gain one before Apply.
  const mediaHashes = entities.length
    ? await loadMediaHashes(entities, stores?.mediaList).catch(failedAs('media'))
    : NO_MEDIA_HASHES;
  return { ...avatars, mediaHashes };
}
