// The first steps of placing an arriving entity, in order: Avatar, images and sound, Blueprint binding,
// placeholders, chip removal. Places and owned rows come after, and depend on the kind of arrival.

import { dropEntityBlueprintChips } from '@/lib/blueprintChips';
import { bindCarriedBlueprints, blueprintBindWorld } from '@/lib/blueprintTravel';
import { placeEntityMedia } from '@/lib/libraryMedia';
import { blueprintIds } from '@/lib/placeholderBlueprints';
import { adoptEntityPlaceholders } from '@/lib/placeholderHomes';
import { placeLibraryPicks } from '@/lib/vrmPickMatch';
import type { Entity } from '@/types';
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
