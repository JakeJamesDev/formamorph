import { loadMediaHashes, NO_MEDIA_HASHES } from '@/lib/libraryMedia';
import { kindOf } from '@/lib/librarySources';
import { loadLibraryVrms, storeHashes } from '@/lib/libraryVrm';
import type { LinkableContent } from '@/lib/linkedContent';
import { libraryPickIds } from '@/lib/vrmPickMatch';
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

/** Read the library Avatars `ids` name, and hash the ones the world's store already holds. Writes nothing. */
export async function loadAvatars(ids: readonly string[], stores: ArrivalStores | undefined): Promise<AvatarReads> {
  if (!ids.length) return { vrms: new Map(), vrmHashes: new Map() };
  const [vrms, vrmHashes] = await Promise.all([loadLibraryVrms(ids), storeHashes(stores?.vrmStore)]).catch(failedAs('avatar'));
  return { vrms, vrmHashes };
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
