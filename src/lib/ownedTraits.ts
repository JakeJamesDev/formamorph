// Traits an entity owns: pure edits of one entity's own trait tree, and the gate input that sees every owner.

import { i18n } from '@/i18n/instance';
import type { Entity, Trait, TraitGroup, TraitLink, Condition } from '@/types';
import { randomUUID } from './uuid';
import { removeGroupPromotingChildren } from './groupTree';
import { newTrait } from './blankWorld';
import { conditionOwnerOf, withConditionOwner, type GateInput, type GateOwner } from './traitGates';
import type { OpeningKey } from './drawnOpening';
import { mapGates } from './gates';
import { offeredWorldTraits, ownsTraits } from './traitTree';
import { nodePlacement, placeableGroupIds, withEntityLists } from './ownerTree';

const traitsOf = (entity: Entity): Trait[] => entity.traits ?? [];
const groupsOf = (entity: Entity): TraitGroup[] => entity.traitGroups ?? [];

/** The entity with its owned lists replaced. An empty list is stored as absent. */
export const withOwnedTraits = (entity: Entity, traits: Trait[], groups: TraitGroup[]): Entity =>
  withEntityLists(entity, { traits, traitGroups: groups });

/** How many items sit at the entity's root: owned traits and groups, and links. */
export const rootCount = (entity: Entity): number =>
  traitsOf(entity).filter((t) => (t.groupId ?? null) === null).length
  + groupsOf(entity).filter((g) => g.parentId === null).length
  + (entity.traitLinks ?? []).filter((l) => (l.groupId ?? null) === null).length;

/** Append a new trait at the entity's root. */
export const addOwnedTrait = (entity: Entity, id: string, name?: string): Entity =>
  withOwnedTraits(entity, [...traitsOf(entity), newTrait(id, rootCount(entity), name)], groupsOf(entity));

/** Append a new group at the entity's root. */
export const addOwnedGroup = (entity: Entity, id: string, name = i18n.t(($) => $.game.ownedTraits.newGroup)): Entity =>
  withOwnedTraits(entity, traitsOf(entity), [
    ...groupsOf(entity),
    { id, name, playerDescription: '', aiDescription: '', parentId: null, order: rootCount(entity) },
  ]);

export const updateOwnedTrait = (entity: Entity, trait: Trait): Entity =>
  withOwnedTraits(entity, traitsOf(entity).map((t) => (t.id === trait.id ? trait : t)), groupsOf(entity));

export const updateOwnedGroup = (entity: Entity, group: TraitGroup): Entity =>
  withOwnedTraits(entity, traitsOf(entity), groupsOf(entity).map((g) => (g.id === group.id ? group : g)));

/** Remove an owned trait, or an owned group whose children move up to its parent. */
export function removeOwnedItem(entity: Entity, id: string): Entity {
  const group = groupsOf(entity).find((g) => g.id === id);
  if (!group) return withOwnedTraits(entity, traitsOf(entity).filter((t) => t.id !== id), groupsOf(entity));
  // Links share the group's slots with the traits, so they renumber with them.
  const links = entity.traitLinks ?? [];
  const named = links.map((l) => ({ ...l, name: l.originalName }));
  const next = removeGroupPromotingChildren(groupsOf(entity), [...traitsOf(entity), ...named], id);
  const placed = new Map(next.leaves.map((leaf) => [leaf.id, leaf]));
  const traits = traitsOf(entity).map((t) => placed.get(t.id) as Trait);
  const moved = links.map((l) => {
    const { name: _name, ...rest } = placed.get(l.id) as TraitLink & { name: string };
    return rest as TraitLink;
  });
  return withEntityLists(entity, { traits, traitGroups: next.groups, traitLinks: moved });
}

/** The writes a trait store over one entity makes, each through `edit` on that entity. */
export function ownedTraitWrites(edit: (change: (entity: Entity) => Entity) => void) {
  return {
    setTraits: (next: Trait[]) => edit((e) => withOwnedTraits(e, next, groupsOf(e))),
    setTraitGroups: (next: TraitGroup[]) => edit((e) => withOwnedTraits(e, traitsOf(e), next)),
    updateTrait: (trait: Trait) => edit((e) => updateOwnedTrait(e, trait)),
    updateTraitGroup: (group: TraitGroup) => edit((e) => updateOwnedGroup(e, group)),
    removeTrait: (id: string) => edit((e) => removeOwnedItem(e, id)),
    removeTraitGroup: (id: string) => edit((e) => removeOwnedItem(e, id)),
  };
}

/** The entity that owns trait or group `id`, with the item itself. */
export function findOwnedItem(
  entities: readonly Entity[], id: string,
): { entity: Entity; trait?: Trait; group?: TraitGroup } | null {
  for (const entity of entities) {
    const trait = entity.traits?.find((t) => t.id === id);
    if (trait) return { entity, trait };
    const group = entity.traitGroups?.find((g) => g.id === id);
    if (group) return { entity, group };
  }
  return null;
}

/** A copy of the entity whose owned traits and groups have fresh ids, so the copy shares none with the
 *  source. In every Gate, a Condition that points inside the source follows to the copy; one that points at
 *  anything else, another copied entity included, keeps its target.
 *  `entityIds` maps each copied entity to its copy; the source is the one that maps to this entity. */
export function remintOwnedTraits(
  entity: Entity, entityIds: ReadonlyMap<string, string> = new Map(), openingIds: ReadonlyMap<string, string> = new Map(),
): Entity {
  const links = entity.traitLinks ?? [];
  const ids = new Map([...traitsOf(entity), ...groupsOf(entity), ...links].map((item) => [item.id, randomUUID()] as const));
  const remap = (id: string | null | undefined) => (id ? ids.get(id) ?? id : id);
  const sourceId = [...entityIds].find(([, copy]) => copy === entity.id)?.[0] ?? entity.id;
  const isSource = (id: string | null) => id === sourceId && sourceId !== entity.id;
  // An Opening Condition on the source's own Openings follows them to the copy's.
  const remapOpening = (key: OpeningKey): OpeningKey => (isSource(key.ownerId)
    ? { ownerId: entity.id, openingId: openingIds.get(key.openingId) ?? key.openingId } : key);
  const remapCondition = (condition: Condition): Condition => {
    if (condition.kind === 'time' || condition.kind === 'weather') return condition;
    if (condition.kind === 'opening') {
      const openings = condition.openings.map(remapOpening);
      return openings.every((key, i) => key === condition.openings[i]) ? condition : { ...condition, openings };
    }
    if (condition.kind === 'playingAs') {
      return isSource(condition.id) ? { ...condition, id: entity.id } : condition;
    }
    const id = ids.get(condition.id);
    const next = id ? { ...condition, id } : condition;
    const owner = conditionOwnerOf(condition);
    return owner?.kind === 'entity' && isSource(owner.id)
      ? withConditionOwner(next, { kind: 'entity', id: entity.id, ...(owner.name !== undefined && { name: entity.name }) })
      : next;
  };
  const gated = mapGates('entity', entity, remapCondition);
  if (!ids.size) return gated;
  const reminted = withOwnedTraits(
    gated,
    traitsOf(gated).map((t) => ({ ...t, id: remap(t.id)!, groupId: remap(t.groupId) })),
    groupsOf(gated).map((g) => ({ ...g, id: remap(g.id)!, parentId: remap(g.parentId) ?? null })),
  );
  // A link's original is a world node, so only the link's own id and its place inside the entity change.
  return links.length
    ? { ...reminted, traitLinks: (reminted.traitLinks ?? links).map((l) => ({ ...l, id: remap(l.id)!, groupId: remap(l.groupId) ?? null })) }
    : reminted;
}

/** Every scope's traits for the gate module: global scope's tree, then each entity that owns a trait or a
 *  group, then the library entities, whose nodes sit at the top level. The global tree leaves out Blueprints
 *  unless `keepBlueprints`, which the editor sets so its rows still read their gates. */
export function traitOwners(
  world: { traits: readonly Trait[]; traitGroups: readonly TraitGroup[]; entities: readonly Entity[] },
  library: readonly Entity[] = [],
  { keepBlueprints = false } = {},
): Pick<GateInput, 'global' | 'owners'> {
  const placeable = placeableGroupIds(world.traitGroups);
  const owner = (e: Entity, parentGroupId: string | null): GateOwner =>
    ({ id: e.id, name: e.name, traits: traitsOf(e), groups: groupsOf(e), parentGroupId });
  return {
    global: keepBlueprints ? { traits: world.traits, groups: world.traitGroups } : offeredWorldTraits(world.traits, world.traitGroups),
    owners: [
      ...world.entities.filter(ownsTraits).map((e) => owner(e, nodePlacement(e.traitPlacement, e, placeable)?.groupId ?? null)),
      ...library.filter(ownsTraits).map((e) => owner(e, null)),
    ],
  };
}

