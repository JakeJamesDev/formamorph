// The first steps of placing an arriving entity, in order: Avatar, images and sound, Blueprint binding,
// placeholders, chip removal. Places and owned rows come after, and depend on the kind of arrival.

import { dropEntityBlueprintChips } from '@/lib/blueprintChips';
import { bindCarriedBlueprints, blueprintBindWorld } from '@/lib/blueprintTravel';
import { placeEntityMedia } from '@/lib/libraryMedia';
import { blueprintIds } from '@/lib/placeholderBlueprints';
import { adoptEntityPlaceholders } from '@/lib/placeholderHomes';
import type { TraitWorld } from '@/lib/portableTraits';
import { placeLibraryPicks } from '@/lib/vrmPickMatch';
import type { Entity, Placeholder } from '@/types';
import type { ArrivalReads, ArrivalStores, ArrivalWorld } from './types';

/** The entity with its Avatar and files in the stores. A store with nothing new keeps its identity. */
export function placeFiles(entity: Entity, stores: ArrivalStores | undefined, reads: ArrivalReads) {
  const picked = placeLibraryPicks([entity], stores?.vrmStore, reads.vrmHashes, reads.vrms);
  const media = placeEntityMedia(picked.entities[0], stores?.mediaList, reads.mediaHashes);
  return { entity: media.entity, vrmStore: picked.store, mediaList: media.list };
}

/**
 * The entity bound to the world's Blueprints and shared placeholders, less the chips that do not belong in its
 * text. `answers` maps a carried reference to the world's placeholder the author picked for it.
 */
export function bindPlaceholders(entity: Entity, world: ArrivalWorld, answers: Record<string, string> | undefined) {
  const bound = bindCarriedBlueprints(entity, blueprintBindWorld(world));
  const adopted = adoptEntityPlaceholders(bound.entity, world.placeholders ?? [], answers);
  const scrubbed = dropEntityBlueprintChips(adopted.entity, blueprintIds(world));
  return {
    entity: scrubbed.entity,
    toAdd: adopted.toAdd,
    connections: adopted.connections,
    chipsRemoved: bound.dropped + scrubbed.dropped,
  };
}

export const withPlaceholders = (world: ArrivalWorld, toAdd: Placeholder[]) =>
  (toAdd.length ? { placeholders: [...(world.placeholders ?? []), ...toAdd] } : {});

/** The overview with each store that changed; nothing when neither did. */
export function withStores(world: ArrivalWorld, next: ArrivalStores) {
  const stores = world.worldOverview;
  const changed = {
    ...(next.vrmStore !== stores?.vrmStore && { vrmStore: next.vrmStore }),
    ...(next.mediaList !== stores?.mediaList && { mediaList: next.mediaList }),
  };
  return Object.keys(changed).length ? { worldOverview: { ...stores, ...changed } } : {};
}

/** What an entity's owned traits and stats bind to. */
export const traitWorldIn = (world: ArrivalWorld): TraitWorld => ({
  traits: world.traits ?? [], traitGroups: world.traitGroups ?? [], entities: world.entities ?? [],
  stats: world.stats ?? [], statGroups: world.statGroups ?? [], items: world.items ?? [], options: world.options ?? [],
});
