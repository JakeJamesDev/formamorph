import { dropBookBlueprintChips } from '@/lib/blueprintChips';
import { carryMap, placedIn } from '@/lib/entityPresence';
import { kindOf } from '@/lib/librarySources';
import { linkToSource } from '@/lib/linkedContent';
import { blueprintIds } from '@/lib/placeholderBlueprints';
import { adoptBookPlaceholders } from '@/lib/placeholderHomes';
import { adoptOwnedTraits } from '@/lib/portableTraits';
import type { ContentLink, Dictionary, Entity, Placeholder } from '@/types';
import { bindPlaceholders, placeFiles } from './placement';
import type { AddArrival, ArrivalReads, ArrivalStores, ArrivalWorld, Arrived } from './types';

/** The copy carrying its link, and what its references resolved to, so a later update resolves to the same things. */
function linked<T extends { link?: ContentLink }>(copy: T, link: ContentLink | undefined, connections: Record<string, string>): T {
  if (!link) return copy;
  return { ...copy, link: Object.keys(connections).length ? { ...link, connections } : link };
}

const withPlaceholders = (world: ArrivalWorld, toAdd: Placeholder[]) =>
  (toAdd.length ? { placeholders: [...(world.placeholders ?? []), ...toAdd] } : {});

/** The overview with each store that changed; nothing when neither did. */
function withStores(world: ArrivalWorld, next: ArrivalStores) {
  const stores = world.worldOverview;
  const changed = {
    ...(next.vrmStore !== stores?.vrmStore && { vrmStore: next.vrmStore }),
    ...(next.mediaList !== stores?.mediaList && { mediaList: next.mediaList }),
  };
  return Object.keys(changed).length ? { worldOverview: { ...stores, ...changed } } : {};
}

/** `world` with one new copy at the end of its list, and whatever the copy needs beside it. */
export function applyAdd<W extends ArrivalWorld>(world: W, { item, source, answers }: AddArrival, reads: ArrivalReads): Arrived<W> {
  const link = source ? linkToSource(source) : item.link;
  const held = world.locations ?? [];
  const heldIds = new Set(held.map((location) => location.id));
  const newLocations = answers.newLocations.filter((location) => !heldIds.has(location.id));
  const places = newLocations.length ? { locations: [...held, ...newLocations] } : {};

  if (kindOf(item) === 'dictionary') {
    const adopted = adoptBookPlaceholders(item as Dictionary, world.placeholders ?? [], answers.placeholders);
    const scrubbed = dropBookBlueprintChips(adopted.book, blueprintIds(world));
    const book = linked(scrubbed.book, link, adopted.connections);
    return {
      world: { ...world, ...places, ...withPlaceholders(world, adopted.toAdd), dictionaries: [...(world.dictionaries ?? []), book] },
      chipsRemoved: scrubbed.dropped,
    };
  }

  const files = placeFiles(item as Entity, world.worldOverview, reads);
  const bound = bindPlaceholders(files.entity, world, answers.placeholders);
  const { locationRefs = [], ...rest } = bound.entity;
  // A membership the world cannot place is dropped rather than left pointing at a location it has not got.
  const used = carryMap(locationRefs, answers.locations, new Set([...heldIds, ...newLocations.map((l) => l.id)]));
  const entities = world.entities ?? [];
  const entity = adoptOwnedTraits(placedIn(rest as Entity, used), {
    traits: world.traits ?? [], traitGroups: world.traitGroups ?? [], entities,
    stats: world.stats ?? [], statGroups: world.statGroups ?? [], items: world.items ?? [], options: world.options ?? [],
  });
  return {
    world: {
      ...world,
      ...places,
      ...withPlaceholders(world, bound.toAdd),
      ...withStores(world, files),
      entities: [...entities, linked(entity, link, { ...bound.connections, ...used })],
    },
    chipsRemoved: bound.chipsRemoved,
  };
}
