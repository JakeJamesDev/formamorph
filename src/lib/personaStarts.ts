/**
 * Page-one regenerate, after a persona switch before the first send. The opening fold settles one persona's start;
 * these add the start of every other persona the player has played, as the state before page one holds it. Pure.
 */
import { playsOnlyWhenPicked } from './entityRelationships';
import { putInstance, startingInstances, type NewId, type StartWorld } from './inventory';
import { playedEntityIds } from './scope';
import { activeOf, settleDefaults, type GateInput } from './traitGates';
import { optionPlacements } from './worldOptions';
import type { PlaythroughState } from './playthroughState';
import type { Entity, Item, ItemInstance, ModifierLedger, PersonaRef, Placement } from '@/types';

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

/** The item units `instances` hold on `ownerId`, or on the player for null. */
const heldUnits = (instances: readonly ItemInstance[], ownerId: string | null, itemId: string) => instances.filter((c) =>
  c.item.kind === 'item' && c.item.itemId === itemId
  && (ownerId === null ? c.where.kind === 'you' : c.where.kind === 'entity' && c.where.id === ownerId));

const quantityOf = (instances: readonly ItemInstance[]) => instances.reduce((n, c) => n + c.quantity, 0);

const onHolder = (ownerId: string | null) => (ownerId === null ? { kind: 'you' as const } : { kind: 'entity' as const, id: ownerId });

/** `instances` with up to `take` units of `itemId` moved from `from` to `to`, and how many moved. */
function moveUnits(
  instances: ItemInstance[], itemId: string, from: string | null, to: string, take: number, items: ReadonlyMap<string, Item>, newId: NewId,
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
    next = putInstance(next, { ...instance, ...(split && { id: newId() }), where: onHolder(to), quantity }, items);
    moved += quantity;
  }
  return { instances: next, moved };
}

/** Wears what `before` shows worn on `ownerId`, where the fold left it carried: it was equipped beside items that
 *  have since moved off that holder. */
function wearAsBefore(
  instances: ItemInstance[], before: PlayedBefore, ownerId: string | null, equippable: ReadonlySet<string>, newId: NewId,
): ItemInstance[] {
  let next = instances;
  for (const { item, equipped, where } of before.itemInstances) {
    if (!equipped || item.kind !== 'item' || !equippable.has(item.itemId)) continue;
    if (ownerId === null ? where.kind !== 'you' : where.kind !== 'entity' || where.id !== ownerId) continue;
    const held = heldUnits(next, ownerId, item.itemId);
    const worn = heldUnits(before.itemInstances, ownerId, item.itemId).filter((c) => c.equipped).length;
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

  // The units of each item that the world gives the player.
  const spare = new Map<string, number>();
  for (const { where, source, quantity } of placements) {
    if (where.kind === 'you' && items.has(source.itemId) && quantity >= 1) {
      spare.set(source.itemId, (spare.get(source.itemId) ?? 0) + Math.floor(quantity));
    }
  }

  let seated = [...instances];
  // The fold gives a cast entity its own items, and skips an unplayed one that plays only when picked.
  for (const ownerId of pickedOnly) {
    const own = placements.filter((p) => p.where.kind === 'entity' && p.where.id === ownerId);
    const given = startingInstances({ ...world, placements: own, options: undefined }, { source: 'world', entityId: ownerId }, newId);
    for (const instance of given) seated = putInstance(seated, { ...instance, where: onHolder(ownerId) }, items);
  }

  const heldBefore = (ownerId: string, itemId: string) => quantityOf(heldUnits(before.itemInstances, ownerId, itemId));
  for (const ownerId of others) {
    for (const itemId of items.keys()) {
      const wanted = () => heldBefore(ownerId, itemId) - quantityOf(heldUnits(seated, ownerId, itemId));
      const fromPlayer = moveUnits(seated, itemId, null, ownerId, Math.min(spare.get(itemId) ?? 0, wanted()), items, newId);
      seated = fromPlayer.instances;
      spare.set(itemId, (spare.get(itemId) ?? 0) - fromPlayer.moved);
      // A switch can leave one persona's own item on another, as a library Persona takes the Custom Persona's.
      for (const donor of pickedOnly) {
        if (donor === ownerId) continue;
        const surplus = quantityOf(heldUnits(seated, donor, itemId)) - heldBefore(donor, itemId);
        seated = moveUnits(seated, itemId, donor, ownerId, Math.min(surplus, wanted()), items, newId).instances;
      }
    }
  }

  if (!others.length) return seated;
  const equippable = new Set(placements.filter((p) => p.equipped).map((p) => p.source.itemId));
  return [null, ...others].reduce((list, ownerId) => wearAsBefore(list, before, ownerId, equippable, newId), seated);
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
  const recordKeys = Object.keys(before.appliedTraitValues).filter((key) => ids.some((id) => key.startsWith(`${id}/`)));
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

/** The default picks of `owners` that have none in `before`, settled against the gates as a first switch settles them. */
export function firstDefaults(before: PlayedBefore, owners: readonly string[], gates: Omit<GateInput, 'active'>): Record<string, string[]> {
  if (!owners.length) return {};
  const { active } = settleDefaults(gates);
  return Object.fromEntries(owners.flatMap((id) => {
    const chosen = before.ownedTraits[id] ? [] : activeOf(active, id);
    return chosen.length ? [[id, [...chosen]]] : [];
  }));
}
