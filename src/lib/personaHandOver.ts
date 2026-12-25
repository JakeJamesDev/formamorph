/**
 * The possessions side of a persona switch during the game (played-persona-ownership Q2, Q3, Q8): the player slot
 * and the newly played entities swap their Item Instances, and an owner played for the first time gets the start a
 * new game would have given it, once. Pure.
 */
import type { BodyWorld } from './bodies';
import { playsOnlyWhenPicked } from './entityRelationships';
import { putInstance, startingInstances, type NewId, type StartWorld } from './inventory';
import { inCast } from './owners';
import { samePersonaRef } from './personaPick';
import { playedEntityIds } from './scope';
import { activeOf, settleDefaults, type GateInput } from './traitGates';
import { optionPlacements } from './worldOptions';
import type { Entity, ItemInstance, ItemInstanceWhere, OwnedTraitStates, PersonaRef, Slot } from '@/types';

/** The slice of play state a switch hands over. */
export interface PersonaHandOverState {
  instances: readonly ItemInstance[];
  ownedTraits: Readonly<OwnedTraitStates>;
  /** The owners whose start has been given. */
  seededOwnerIds: readonly string[];
}

/** The authored slice the hand-over reads. `entities` are the world's; `gates` is the gate module's input under the
 *  incoming persona, which its default picks settle against. */
export interface PersonaHandOverWorld extends StartWorld {
  entities: readonly Entity[];
  slots?: readonly Slot[];
  gates: Omit<GateInput, 'active'>;
}

/** The entity a persona reference plays as its own: the referenced entity, or the Custom Persona entity under None. */
function ownEntityId(ref: PersonaRef, entities: readonly Entity[]): string | null {
  if (ref.source !== 'none') return ref.entityId;
  return entities.find((e) => e.customPersona)?.id ?? null;
}

/** The owners whose start a new game gives under `persona`: every played owner and every owner in the cast. */
export function openingSeededOwners(entities: readonly Entity[], persona: PersonaRef): string[] {
  const played = playedEntityIds(persona, entities);
  return [...new Set([...played, ...entities.filter((e) => inCast(e, persona)).map((e) => e.id)])];
}

/** The seeded owners a save without the record reads as: what a new game under the persona on load seeds, and every
 *  owner with saved picks. */
export const fallbackSeededOwners = (entities: readonly Entity[], persona: PersonaRef, ownedTraits: Readonly<OwnedTraitStates>): string[] =>
  [...new Set([...openingSeededOwners(entities, persona), ...Object.keys(ownedTraits)])];

/** The default picks of the `owners` that have none in `ownedTraits`: each scope's defaults settled against the gates,
 *  as a new game settles them. */
export function firstDefaults(ownedTraits: Readonly<OwnedTraitStates>, owners: readonly string[], gates: Omit<GateInput, 'active'>): Record<string, string[]> {
  const unpicked = owners.filter((id) => !ownedTraits[id]);
  if (!unpicked.length) return {};
  const { active } = settleDefaults(gates);
  return Object.fromEntries(unpicked.flatMap((id) => {
    const chosen = activeOf(active, id);
    return chosen.length ? [[id, [...chosen]]] : [];
  }));
}

/**
 * The state after the played side changes from `from` to `to`. The player slot goes to `from`'s own entity when that
 * entity stops being played; every entity played under `to` and not under `from` hands its Item Instances to the
 * player slot, equipped state kept: the inventory settle after it unequips what a Body has no room for. A newly played owner
 * not yet seeded gets its starting Item Instances when it plays only when picked, and its default picks when it has
 * none saved.
 */
export function handOverPersona(
  state: PersonaHandOverState, from: PersonaRef, to: PersonaRef, world: PersonaHandOverWorld & BodyWorld, newId: NewId,
): PersonaHandOverState {
  if (samePersonaRef(from, to)) return state;
  const { entities } = world;
  const before = new Set(playedEntityIds(from, entities));
  const after = playedEntityIds(to, entities);
  const joining = after.filter((id) => !before.has(id));
  const outgoing = ownEntityId(from, entities);
  const outTo: ItemInstanceWhere | null = outgoing !== null && !after.includes(outgoing) ? { kind: 'entity', id: outgoing } : null;
  const you: ItemInstanceWhere = { kind: 'you' };
  const joins = (where: ItemInstanceWhere) => where.kind === 'entity' && joining.includes(where.id);

  const items = new Map((world.items ?? []).map((item) => [item.id, item]));
  const moved: ItemInstance[] = [];
  let instances: ItemInstance[] = [];
  for (const instance of state.instances) {
    const where = instance.where.kind === 'you' ? outTo : joins(instance.where) ? you : null;
    if (!where) instances.push(instance);
    else moved.push({ ...instance, where });
  }
  for (const instance of moved) instances = putInstance(instances, instance, items);

  const seeded = new Set(state.seededOwnerIds);
  const fresh = joining.filter((id) => !seeded.has(id));
  // Starting Item Instances: as a new game seeds them under `to`, for the owners whose placements it skipped.
  const seedIds = new Set(fresh.filter((id) => {
    const entity = entities.find((e) => e.id === id);
    return !!entity && playsOnlyWhenPicked(entity);
  }));
  if (seedIds.size) {
    const placements = [...world.placements ?? [], ...optionPlacements(world.options, world.optionValues)]
      .filter((p) => p.where.kind === 'entity' && seedIds.has(p.where.id));
    const seededInstances = startingInstances({ ...world, placements, options: undefined }, to, newId);
    for (const instance of seededInstances) instances = putInstance(instances, instance, items);
  }

  const picks = Object.entries(firstDefaults(state.ownedTraits, fresh, world.gates)).map(([id, chosen]) => [id, { chosen }]);
  const ownedTraits = picks.length ? { ...state.ownedTraits, ...Object.fromEntries(picks) } : state.ownedTraits;

  return {
    instances, ownedTraits, seededOwnerIds: fresh.length ? [...state.seededOwnerIds, ...fresh] : state.seededOwnerIds,
  };
}
