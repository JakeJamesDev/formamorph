/**
 * Page-one regenerate, after a persona switch before the first send. The opening fold settles one persona's start;
 * these settle what the state before page one says of the other personas, and of a persona new to page one. Pure.
 */
import { playsOnlyWhenPicked } from './entityRelationships';
import { instancesAt, putInstance, startingInstances, type NewId, type StartWorld } from './inventory';
import { splitRecordKey } from './ownedTraitState';
import { playedEntityIds } from './scope';
import { optionPlacements } from './worldOptions';
import type { PlaythroughState } from './playthroughState';
import type { Entity, Item, ItemInstance, ItemInstanceWhere, ModifierLedger, PersonaRef, Placement } from '@/types';

/** What the state from before page one says of the personas played up to the send. */
export type PlayedBefore = Readonly<Pick<PlaythroughState, 'itemInstances' | 'seededOwnerIds' | 'playedLibraryPersonaIds'> & KeptSlices>;

/** The slices that hold a persona's own traits and stats. */
type KeptSlices = Pick<PlaythroughState, 'ownedTraits' | 'cascadeOffTraitIds' | 'appliedTraitValues' | 'entityStats' | 'entityStatBaseline' | 'modifiers'>;

/**
 * The owners, other than the ones `persona` plays, that the player may have played. A persona-only Persona or the
 * Custom Persona entity counts only when it had its start. A cast Persona always counts, since no state says
 * whether it was played.
 */
function otherPersonas(before: PlayedBefore, entities: readonly Entity[], persona: PersonaRef): string[] {
  const current = new Set(playedEntityIds(persona, entities));
  const had = new Set(before.seededOwnerIds ?? []);
  const world = entities.filter((e) => (e.persona || e.customPersona) && (!playsOnlyWhenPicked(e) || had.has(e.id)));
  return [...world.map((e) => e.id), ...before.playedLibraryPersonaIds].filter((id) => !current.has(id));
}

const YOU: ItemInstanceWhere = { kind: 'you' };
const onEntity = (id: string): ItemInstanceWhere => ({ kind: 'entity', id });

/** The Item Instances of `itemId` at `where`. */
const heldUnits = (instances: readonly ItemInstance[], where: ItemInstanceWhere, itemId: string) =>
  instancesAt(instances, where).filter((c) => c.item.kind === 'item' && c.item.itemId === itemId);

const quantityOf = (instances: readonly ItemInstance[]) => instances.reduce((n, c) => n + c.quantity, 0);

/** `instances` with up to `take` units of `itemId` moved from `from` to `to`, and how many moved. */
function moveUnits(
  instances: ItemInstance[], itemId: string, from: ItemInstanceWhere, to: ItemInstanceWhere, take: number, items: ReadonlyMap<string, Item>, newId: NewId,
): { instances: ItemInstance[]; moved: number } {
  let next = instances;
  let moved = 0;
  for (const instance of heldUnits(instances, from, itemId)) {
    const quantity = Math.min(take - moved, instance.quantity);
    if (quantity <= 0) break;
    const split = quantity < instance.quantity;
    next = split
      ? next.map((c) => (c.id === instance.id ? { ...c, quantity: c.quantity - quantity } : c))
      : next.filter((c) => c.id !== instance.id);
    next = putInstance(next, { ...instance, ...(split && { id: newId() }), where: to, quantity }, items);
    moved += quantity;
  }
  return { instances: next, moved };
}

/** Takes off what `before` shows only carried by `holder`, so it frees its slot for what the switch left worn. */
function carryAsBefore(
  instances: ItemInstance[], before: PlayedBefore, holder: ItemInstanceWhere, items: ReadonlyMap<string, Item>,
): ItemInstance[] {
  let next = instances;
  for (const itemId of items.keys()) {
    const was = heldUnits(before.itemInstances, holder, itemId);
    if (!was.length) continue;
    const worn = heldUnits(next, holder, itemId).filter((c) => c.equipped);
    for (const instance of worn.slice(was.filter((c) => c.equipped).length)) next = putInstance(next, { ...instance, equipped: undefined }, items);
  }
  return next;
}

/** Wears what `before` shows worn by `holder`, where the fold left it carried: it was equipped beside items that
 *  have since moved off that holder. */
function wearAsBefore(
  instances: ItemInstance[], before: PlayedBefore, holder: ItemInstanceWhere, equippable: ReadonlySet<string>, newId: NewId,
): ItemInstance[] {
  let next = instances;
  for (const { item, equipped } of instancesAt(before.itemInstances, holder)) {
    if (!equipped || item.kind !== 'item' || !equippable.has(item.itemId)) continue;
    const held = heldUnits(next, holder, item.itemId);
    const worn = heldUnits(before.itemInstances, holder, item.itemId).filter((c) => c.equipped).length;
    if (held.filter((c) => c.equipped).length >= worn) continue;
    const carried = held.find((c) => !c.equipped);
    if (!carried) continue;
    if (carried.quantity === 1) next = next.map((c) => (c.id === carried.id ? { ...c, equipped } : c));
    else {
      next = [...next.map((c) => (c.id === carried.id ? { ...c, quantity: c.quantity - 1 } : c)), { ...carried, id: newId(), quantity: 1, equipped }];
    }
  }
  return next;
}

/**
 * The fold's starting Item Instances with each other persona's start added back. An item the setup gives the player
 * or a persona goes to the persona that `before` shows holding it, else where the setup puts it. Each stays one set.
 */
export function seatPersonaStarts(
  instances: readonly ItemInstance[], before: PlayedBefore, world: StartWorld, persona: PersonaRef, newId: NewId,
): ItemInstance[] {
  const entities = world.entities ?? [];
  const items = new Map((world.items ?? []).map((item) => [item.id, item]));
  const placements: Placement[] = [...world.placements ?? [], ...optionPlacements(world.options, world.optionValues)];
  const others = otherPersonas(before, entities, persona);
  const pickedOnly = others.filter((id) => entities.some((e) => e.id === id && playsOnlyWhenPicked(e)));

  // The units of each item that the setup gives the player and a switch can leave with another persona: the world's,
  // and the Custom Persona entity's, which stays played as the persona beside it changes.
  const custom = entities.find((e) => e.customPersona && playedEntityIds(persona, entities).includes(e.id))?.id;
  const spare = new Map<string, number>();
  for (const { where, source, quantity } of placements) {
    if ((where.kind === 'you' || (where.kind === 'entity' && where.id === custom)) && items.has(source.itemId) && quantity >= 1) {
      spare.set(source.itemId, (spare.get(source.itemId) ?? 0) + Math.floor(quantity));
    }
  }

  let seated = [...instances];
  // The fold gives a cast entity its own items, and skips an unplayed one that plays only when picked.
  for (const ownerId of pickedOnly) {
    const own = placements.filter((p) => p.where.kind === 'entity' && p.where.id === ownerId);
    const given = startingInstances({ ...world, placements: own, options: undefined }, { source: 'world', entityId: ownerId }, newId);
    for (const instance of given) seated = putInstance(seated, { ...instance, where: onEntity(ownerId) }, items);
  }

  const heldBefore = (ownerId: string, itemId: string) => quantityOf(heldUnits(before.itemInstances, onEntity(ownerId), itemId));
  for (const ownerId of others) {
    for (const itemId of items.keys()) {
      const wanted = () => heldBefore(ownerId, itemId) - quantityOf(heldUnits(seated, onEntity(ownerId), itemId));
      const fromPlayer = moveUnits(seated, itemId, YOU, onEntity(ownerId), Math.min(spare.get(itemId) ?? 0, wanted()), items, newId);
      seated = fromPlayer.instances;
      spare.set(itemId, (spare.get(itemId) ?? 0) - fromPlayer.moved);
      // A switch can leave one persona's own item on another, as a library Persona takes the Custom Persona's.
      for (const donor of pickedOnly) {
        if (donor === ownerId) continue;
        const surplus = quantityOf(heldUnits(seated, onEntity(donor), itemId)) - heldBefore(donor, itemId);
        seated = moveUnits(seated, itemId, onEntity(donor), onEntity(ownerId), Math.min(surplus, wanted()), items, newId).instances;
      }
    }
  }

  if (!others.length) return seated;
  const equippable = new Set(placements.filter((p) => p.equipped).map((p) => p.source.itemId));
  const holders = others.map(onEntity);
  seated = holders.reduce((list, holder) => carryAsBefore(list, before, holder, items), seated);
  return [YOU, ...holders].reduce((list, holder) => wearAsBefore(list, before, holder, equippable, newId), seated);
}

/** The stat values of one holder's item rows, summed by stat. */
const itemValues = (modifiers: ModifierLedger, ownerId: string) => {
  const sums = new Map<string, number>();
  for (const { origin, values } of modifiers[ownerId] ?? []) {
    if (origin.kind === 'trait') continue;
    for (const [statId, value] of Object.entries(values)) sums.set(statId, (sums.get(statId) ?? 0) + value);
  }
  return sums;
};

/**
 * The fold's slices with the traits and stats of each other persona that it leaves out of play, so it applies none
 * of their traits. Those are as `before` holds them, their item rows moved to what the fold leaves on them.
 */
export function keptPersonaSlices(fold: KeptSlices, before: PlayedBefore, entities: readonly Entity[], persona: PersonaRef): KeptSlices {
  const ids = otherPersonas(before, entities, persona).filter((id) => {
    const entity = entities.find((e) => e.id === id);
    return !entity || playsOnlyWhenPicked(entity);
  });
  const asBefore = <T,>(now: Readonly<Record<string, T>>, was: Readonly<Record<string, T>>, keys: readonly string[] = ids) =>
    ({ ...now, ...Object.fromEntries(keys.flatMap((key) => (was[key] === undefined ? [] : [[key, was[key]]]))) });

  const stats = ids.flatMap((id) => {
    const held = before.entityStats[id];
    if (!held) return [];
    const was = itemValues(before.modifiers, id);
    const now = itemValues(fold.modifiers, id);
    return [[id, held.map((stat) => {
      const moved = (now.get(stat.id) ?? 0) - (was.get(stat.id) ?? 0);
      return moved ? { ...stat, value: Number(stat.value) + moved } : stat;
    })] as const];
  });
  const traitCopies = ids.flatMap((id) => {
    const copies = (before.modifiers[id] ?? []).filter((c) => c.origin.kind === 'trait');
    return copies.length ? [[id, [...copies, ...(fold.modifiers[id] ?? []).filter((c) => c.origin.kind !== 'trait')]]] : [];
  });
  const recordKeys = Object.keys(before.appliedTraitValues).filter((key) => {
    const [owner] = splitRecordKey(key);
    return owner !== null && ids.includes(owner);
  });
  const offByGate = before.cascadeOffTraitIds.owners;
  return {
    ownedTraits: asBefore(fold.ownedTraits, before.ownedTraits),
    cascadeOffTraitIds: offByGate
      ? { ...fold.cascadeOffTraitIds, owners: asBefore(fold.cascadeOffTraitIds.owners ?? {}, offByGate) }
      : fold.cascadeOffTraitIds,
    appliedTraitValues: asBefore(fold.appliedTraitValues, before.appliedTraitValues, recordKeys),
    entityStats: { ...fold.entityStats, ...Object.fromEntries(stats) },
    entityStatBaseline: asBefore(fold.entityStatBaseline, before.entityStatBaseline),
    modifiers: { ...fold.modifiers, ...Object.fromEntries(traitCopies) },
  };
}

/** The owners `persona` plays that had no start yet: page one's persona is gone and this one stays. */
export function newlyPlayed(before: PlayedBefore, entities: readonly Entity[], persona: PersonaRef): string[] {
  const had = new Set(before.seededOwnerIds ?? []);
  return playedEntityIds(persona, entities).filter((id) => !had.has(id));
}
