// The repair of a world whose entities still pick Avatars from this device's library. Not an arrival: it places
// Avatars only, and leaves each pick it has no file for.

import { supporterCopyAllows } from '@/lib/supporterCopy';
import { libraryPickIds, placeLibraryPicks } from '@/lib/vrmPickMatch';
import ModelStorageService from '@/services/ModelStorageService';
import { failedAs, loadAvatars, type AvatarReads } from './load';
import { withStores } from './placement';
import type { ArrivalWorld } from './types';

/** Read the library Avatars the world's entities pick, less those a Supporter Copy keeps to another world. */
export async function loadRepair(world: ArrivalWorld, worldId: string): Promise<AvatarReads> {
  const picked = new Set(libraryPickIds(world.entities ?? []));
  if (!picked.size) return loadAvatars([], world.worldOverview);
  const library = await ModelStorageService.getModelMetadata({ includeHidden: true }).catch(failedAs('avatar'));
  const usable = library.filter((avatar) => picked.has(avatar.id) && supporterCopyAllows(avatar, { addToWorld: worldId }));
  const reads = await loadAvatars(usable.map((avatar) => avatar.id), world.worldOverview);
  // The library skips a record whose file it cannot read, which here is a failed read.
  const unread = usable.find((avatar) => !reads.vrms.has(avatar.id));
  return unread ? failedAs('avatar')(new Error(`Could not read Avatar ${unread.id}`)) : reads;
}

/** `world` with every Avatar Load read placed in its store, and how many of the store's Avatars the repaired picks
 *  name. With nothing to repair, the same object comes back. */
export function repairAvatars<W extends ArrivalWorld>(world: W, reads: AvatarReads): { world: W; avatars: number } {
  const used = new Set<string>();
  let vrmStore = world.worldOverview?.vrmStore;
  const entities = world.entities?.map((entity) => {
    if (entity.vrmPick?.kind !== 'library' || !reads.vrms.has(entity.vrmPick.id)) return entity;
    const placed = placeLibraryPicks([entity], vrmStore, reads.vrmHashes, reads.vrms);
    vrmStore = placed.store;
    const [repaired] = placed.entities;
    if (repaired.vrmPick?.kind === 'world') used.add(repaired.vrmPick.id);
    return repaired;
  });
  if (!used.size) return { world, avatars: 0 };
  return { world: { ...world, ...withStores(world, { ...world.worldOverview, vrmStore }), entities }, avatars: used.size };
}
