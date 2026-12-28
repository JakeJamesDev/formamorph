import { dropBookBlueprintChips } from '@/lib/blueprintChips';
import { withMembership, withoutMembership } from '@/lib/entityPlaces';
import { carriedMembership, withCarriedRoutine } from '@/lib/entityPresence';
import { kindOf } from '@/lib/librarySources';
import { KEPT_ON_UPDATE, linkToSource, type LinkableContent } from '@/lib/linkedContent';
import { blueprintIds } from '@/lib/placeholderBlueprints';
import { adoptBookPlaceholders } from '@/lib/placeholderHomes';
import { adoptOwnedTraits } from '@/lib/portableTraits';
import { randomUUID } from '@/lib/uuid';
import type { ContentLink, Dictionary, Entity } from '@/types';
import { bindPlaceholders, placeFiles, traitWorldIn, withPlaceholders, withStores } from './placement';
import type { ArrivalReads, ArrivalWorld, Arrived, UpdateArrival } from './types';

/** The item's content under the fields the world owns on `copy`. The item's Skills and Body name its own world's. */
function overCopy<T extends LinkableContent>(copy: T, item: T): T {
  const { skills: _skills, body: _body, ...content } = item as T & Pick<Entity, 'skills' | 'body'>;
  const kept = Object.entries(copy).filter(([field]) => KEPT_ON_UPDATE.includes(field));
  return { ...content, ...Object.fromEntries(kept) } as T;
}

/** The copy's new link. A stored connection stays while `item` still names its reference; `made` are this update's own. */
function relinked(copy: LinkableContent, { item, source }: UpdateArrival, made: Record<string, string>): ContentLink {
  const named = new Set([...(item.sharedPlaceholders ?? []), ...((item as Entity).locationRefs ?? [])].map((ref) => ref.id));
  const held = Object.entries(copy.link?.connections ?? {}).filter(([id]) => named.has(id));
  const connections = { ...Object.fromEntries(held), ...made };
  return { ...linkToSource(source), ...(Object.keys(connections).length && { connections }) };
}

/** `entity` placed through the copy's connections. With a kind it takes the item's routine; a copy that loses its kind
 *  takes the item's membership as a first add would (Q33). Otherwise the copy's own membership stands. */
function placed({ locationRefs, ...entity }: Entity, copy: Entity, world: ArrivalWorld): Entity {
  const connections = copy.link?.connections ?? {};
  const known = new Set((world.locations ?? []).map((location) => location.id));
  const source = { ...entity, locationRefs };
  if (entity.kind) return withoutMembership(withCarriedRoutine(entity, source, connections, known, entity.kind));
  return copy.kind ? withMembership(entity, carriedMembership(source, connections, known)) : entity;
}

const replacing = <T extends { id: string }>(list: readonly T[] | undefined, next: T): T[] =>
  (list ?? []).map((row) => (row.id === next.id ? next : row));

/** `world` with one copy rewritten to its library item's content, and whatever the copy needs beside it. */
export function applyUpdate<W extends ArrivalWorld>(world: W, arrival: UpdateArrival, reads: ArrivalReads): Arrived<W> {
  const { copyId, item } = arrival;

  if (kindOf(item) === 'dictionary') {
    const copy = world.dictionaries?.find((book) => book.id === copyId);
    if (!copy) return { world, chipsRemoved: 0 };
    const adopted = adoptBookPlaceholders(overCopy(copy, item as Dictionary), world.placeholders ?? [], copy.link?.connections);
    const scrubbed = dropBookBlueprintChips(adopted.book, blueprintIds(world));
    const book: Dictionary = {
      ...scrubbed.book,
      // The copy's own ids in order, so the entry open in the editor stays open.
      entries: scrubbed.book.entries.map((entry, index) => ({ ...entry, id: copy.entries[index]?.id ?? randomUUID() })),
      link: relinked(copy, arrival, adopted.connections),
    };
    return {
      world: { ...world, ...withPlaceholders(world, adopted.toAdd), dictionaries: replacing(world.dictionaries, book) },
      chipsRemoved: scrubbed.dropped,
    };
  }

  const copy = world.entities?.find((entity) => entity.id === copyId);
  if (!copy) return { world, chipsRemoved: 0 };
  const files = placeFiles(overCopy(copy, item as Entity), world.worldOverview, reads);
  const bound = bindPlaceholders(files.entity, world, copy.link?.connections);
  const entity = adoptOwnedTraits(placed(bound.entity, copy, world), traitWorldIn(world));
  return {
    world: {
      ...world,
      ...withPlaceholders(world, bound.toAdd),
      ...withStores(world, files),
      entities: replacing(world.entities, { ...entity, link: relinked(copy, arrival, bound.connections) }),
    },
    chipsRemoved: bound.chipsRemoved,
  };
}
