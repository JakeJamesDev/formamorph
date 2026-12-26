// Editor edits of an entity's links: removal, the link's overrides, Detach, and the cascade when an
// original goes.

import type { BlueprintOverrides, Condition, ConditionOwner, Entity, Requirement, Trait, TraitGroup, TraitLink, TraitLinkFields, StatLinkFields } from '@/types';
import { randomUUID } from './uuid';
import { broughtIds, makeLink, originalOf, type OwnerWorld } from './owners';
import {
  effectiveLinkTrait, resetLinkOverride, resetLinkOverrides, resetLinkTraitOverrides, setLinkEdits, setLinkOverride, linkFieldsOf, sameValue, withOverride,
} from './blueprints';
import { blueprintItemIds, blueprintsGroup, buildTraitTree, flattenTraitTree, groupsBelow, isBlueprintItem, isDescendantGroup } from './traitTree';
import { rootCount, withOwnedTraits } from './ownedTraits';
import { mapGates, mapRequirements, type ConditionMap } from './gates';
import { uniqueNamed, type Named } from './carriedBinding';
import { statBroughtIds, statLinkFieldsOf, type StatLinkWorld } from './statLinks';
import { SELF_ENTITY } from './portableTraits';
import { conditionOwnerOf } from './traitGates';
import { ancestors, parentLookup } from './ancestors';
import { withEntityLists } from './ownerTree';

type WorldTraitLists = Pick<OwnerWorld, 'traits' | 'traitGroups'> & Partial<StatLinkWorld>;

/** The entity with its links replaced. No links are stored as absent. */
const withLinks = (entity: Entity, links: TraitLink[]): Entity => withEntityLists(entity, { traitLinks: links });

/** The entity with one link rewritten through `edit`. */
const withLink = (entity: Entity, linkId: string, edit: (link: TraitLink) => TraitLink): Entity =>
  withLinks(entity, (entity.traitLinks ?? []).map((l) => (l.id === linkId ? edit(l) : l)));

/** The world groups from the top down to the original, the original last. Empty when it is gone. */
export function originalPath(world: WorldTraitLists, originalId: string): string[] {
  const original = originalOf(world, originalId);
  if (!original) return [];
  const byId = new Map(world.traitGroups.map((g) => [g.id, g]));
  const start = original.kind === 'trait' ? original.item.groupId : original.item.parentId;
  const above = start ? [start, ...ancestors(start, parentLookup(world.traitGroups, (g) => g.parentId))] : [];
  return [...above.reverse().flatMap((id) => byId.get(id)?.name ?? []), original.item.name];
}

/** The traits a link's row at `originalId` brings, in tree order, each as the link reads it. */
export function linkedTraits(world: WorldTraitLists, link: TraitLink, originalId: string): Trait[] {
  const rows = flattenTraitTree(buildTraitTree(world.traitGroups, world.traits));
  return rows
    .filter((r) => r.leaf && (r.id === originalId || (r.leaf.groupId != null && isDescendantGroup([...world.traitGroups], originalId, r.leaf.groupId))))
    .map((r) => effectiveLinkTrait(r.leaf!, link));
}

/** How many links across `entities` point at the originals. */
export function linksTo(entities: readonly Entity[], originalIds: string | ReadonlySet<string>): number {
  const at = typeof originalIds === 'string' ? new Set([originalIds]) : originalIds;
  return entities.reduce((n, e) => n + (e.traitLinks ?? []).filter((l) => at.has(l.originalId)).length, 0);
}

/** Every entity without its links to the originals; the same array when none links one. */
export function dropLinksTo(entities: Entity[], originalIds: string | ReadonlySet<string>): Entity[] {
  const gone = typeof originalIds === 'string' ? new Set([originalIds]) : originalIds;
  const linksGone = (e: Entity) => e.traitLinks?.some((l) => gone.has(l.originalId));
  if (!entities.some(linksGone)) return entities;
  return entities.map((e) => (linksGone(e) ? withLinks(e, e.traitLinks!.filter((l) => !gone.has(l.originalId))) : e));
}

/** Link the original at the end of the owner's top level. Null when the id is not a Blueprints item. */
export function addLink(world: WorldTraitLists, owner: Entity, originalId: string, id: string): Entity | null {
  if (!isBlueprintItem(world, originalId)) return null;
  const link = makeLink(world, originalId, id, { groupId: null, order: rootCount(owner) });
  return link && withLinks(owner, [...(owner.traitLinks ?? []), link]);
}

/** Remove one link. The original is untouched. */
export const removeLink = (entity: Entity, linkId: string): Entity =>
  withLinks(entity, (entity.traitLinks ?? []).filter((l) => l.id !== linkId));

/** Override one field on an original trait the link brings; the original's current value is the snapshot.
 *  The entity as it is when the trait is not a world trait. */
export function setLinkField<K extends keyof TraitLinkFields>(
  world: WorldTraitLists, entity: Entity, linkId: string, traitId: string, field: K, value: TraitLinkFields[K],
): Entity {
  const trait = world.traits.find((t) => t.id === traitId);
  return trait ? withLink(entity, linkId, (l) => setLinkOverride(l, trait, field, value)) : entity;
}

/** Write an editor's edit of one trait the link brings as the link's overrides on the fields it changed. The
 *  entity as it is when the trait is not a world trait. */
export function editLinkTrait(world: WorldTraitLists, entity: Entity, linkId: string, traitId: string, edited: Trait): Entity {
  const trait = world.traits.find((t) => t.id === traitId);
  return trait ? withLink(entity, linkId, (l) => setLinkEdits(l, trait, edited)) : entity;
}

/** Read one trait of a linked group live again. */
export const resetLinkTrait = (entity: Entity, linkId: string, traitId: string): Entity =>
  withLink(entity, linkId, (l) => resetLinkTraitOverrides(l, traitId));

/** Read one field on one trait live again. */
export const resetLinkField = (entity: Entity, linkId: string, traitId: string, field: keyof TraitLinkFields): Entity =>
  withLink(entity, linkId, (l) => resetLinkOverride(l, traitId, field));

/** Read the whole original live again: Reset to Blueprint. */
export const resetLink = (entity: Entity, linkId: string): Entity => withLink(entity, linkId, resetLinkOverrides);

/** The original and, for a group, its live subtree. */
function brought(world: WorldTraitLists, link: TraitLink): { groups: TraitGroup[]; traits: Trait[] } | null {
  const original = originalOf(world, link.originalId);
  if (!original) return null;
  if (original.kind === 'trait') return { groups: [], traits: [original.item] };
  const groups = [original.item, ...groupsBelow(world.traitGroups, original.item.id)];
  const ids = new Set(groups.map((g) => g.id));
  return { groups, traits: world.traits.filter((t) => t.groupId != null && ids.has(t.groupId)) };
}

type TraitTarget = Extract<Condition, { kind: 'trait' | 'group' }>;

/** Aims a trait or group Condition at its detached copy, when `reads` its owner. */
const followCopies = (
  copyOf: (condition: TraitTarget) => string | undefined, reads: (owner: ConditionOwner | undefined) => boolean,
): ConditionMap =>
  (condition) => {
    if (condition.kind !== 'trait' && condition.kind !== 'group') return condition;
    const id = copyOf(condition);
    return id && reads(conditionOwnerOf(condition)) ? { ...condition, id } : condition;
  };

/** `overrides` with each `field` Gate rewritten by `map`; `follow` is what the Blueprint becomes. A stored snapshot stays. */
function followedGates<T extends object>(
  overrides: Record<string, BlueprintOverrides<T>> | undefined, field: keyof T,
  blueprints: ReadonlyMap<string, Requirement[]>, map: ConditionMap, follow: ConditionMap,
): Record<string, BlueprintOverrides<T>> | undefined {
  let next = overrides;
  // A stored Override is rewritten even where this world does not hold its Blueprint record.
  for (const id of new Set([...blueprints.keys(), ...Object.keys(overrides ?? {})])) {
    const stored = next?.[id]?.[field];
    const blueprint = blueprints.get(id);
    const current = (stored ? stored.value : blueprint) as Requirement[] | undefined;
    if (!current) continue;
    const value = mapRequirements(current, map);
    if (value === current) continue;
    const snapshot = (stored ? stored.blueprint : mapRequirements(blueprint!, follow)) as T[keyof T];
    if (!stored && sameValue(value, snapshot)) continue;
    next = { ...next, [id]: withOverride(next?.[id], field, value as T[keyof T], snapshot) };
  }
  return next;
}

/** The entity with `map` over each Gate its Links read, stored as Overrides on the Link. */
function followLinkGates(world: WorldTraitLists, entity: Entity, map: ConditionMap, follow: ConditionMap): Entity {
  const stats = { stats: world.stats ?? [], statGroups: world.statGroups ?? [] };
  const traitLinks = entity.traitLinks?.map((link) => {
    const ids = new Set(broughtIds(world, link.originalId));
    const gates = new Map(world.traits.filter((t) => ids.has(t.id)).map((t) => [t.id, linkFieldsOf(t).requires]));
    const overrides = followedGates<TraitLinkFields>(link.overrides, 'requires', gates, map, follow);
    return overrides === link.overrides ? link : { ...link, overrides };
  });
  const statLinks = entity.statLinks?.map((link) => {
    const ids = new Set(statBroughtIds(stats, link.originalId));
    const gates = new Map(stats.stats.filter((s) => ids.has(s.id)).map((s) => [s.id, statLinkFieldsOf(s).enabledWhen]));
    const overrides = followedGates<StatLinkFields>(link.overrides, 'enabledWhen', gates, map, follow);
    return overrides === link.overrides ? link : { ...link, overrides };
  });
  return { ...entity, ...(traitLinks && { traitLinks }), ...(statLinks && { statLinks }) };
}

/**
 * Replace a link with an owned copy of what it brings, in the link's place, under new ids. The copy takes
 * each trait as the link reads it, and the entity's Conditions follow it. `follow` aims the Conditions of
 * every other record that name the entity as their owner. Null when the link or its original is gone.
 */
export function detachLink(
  world: WorldTraitLists, entity: Entity, linkId: string,
): { entity: Entity; newId: string; follow: ConditionMap } | null {
  const link = entity.traitLinks?.find((l) => l.id === linkId);
  const items = link && brought(world, link);
  if (!link || !items) return null;
  const ids = new Map([...items.groups, ...items.traits].map((x) => [x.id, randomUUID()] as const));
  // The original takes the link's place; everything below it keeps its place inside the copy.
  const isOriginal = (id: string) => id === link.originalId;
  const traits = items.traits.map((t): Trait => ({
    ...effectiveLinkTrait(t, link),
    id: ids.get(t.id)!,
    groupId: isOriginal(t.id) ? link.groupId : ids.get(t.groupId!)!,
    order: isOriginal(t.id) ? link.order ?? 0 : t.order,
  }));
  const groups = items.groups.map((g): TraitGroup => ({
    ...g,
    id: ids.get(g.id)!,
    parentId: isOriginal(g.id) ? link.groupId : ids.get(g.parentId!)!,
    order: isOriginal(g.id) ? link.order ?? 0 : g.order,
  }));
  const owned = withOwnedTraits(entity, [...(entity.traits ?? []), ...traits], [...(entity.traitGroups ?? []), ...groups]);
  // Inside the entity, a Condition with no owner reads it too.
  // A library entity names itself `SELF_ENTITY`.
  const isEntity = (owner: ConditionOwner) => owner.kind === 'entity' && (owner.id === entity.id || owner.id === SELF_ENTITY);
  // A library entity keeps the ids of the world it came from, so one that no record holds reads by its name.
  const held = new Set([world.traits, world.traitGroups, entity.traits ?? [], entity.traitGroups ?? []].flat().map((x) => x.id));
  const idByName = (c: TraitTarget) => (c.id && !held.has(c.id)
    ? uniqueNamed<Named>(c.kind === 'trait' ? world.traits : world.traitGroups, c.name)?.id : undefined);
  const own = followCopies((c) => ids.get(c.id) ?? ids.get(idByName(c) ?? ''), (owner) => !owner || isEntity(owner));
  const follow = followCopies((c) => ids.get(c.id), (owner) => owner?.kind === 'entity' && owner.id === entity.id);
  return {
    entity: mapGates('entity', followLinkGates(world, removeLink(owned, linkId), own, follow), own, { links: false }),
    newId: ids.get(link.originalId)!,
    follow,
  };
}

/** The world and entities after the Blueprints group goes, with what the confirmation reports. */
export interface BlueprintsRemoval {
  traits: Trait[];
  traitGroups: TraitGroup[];
  entities: Entity[];
  /** Links turned into their entity's own copy. */
  detached: number;
  /** Whether any unlinked item moves to the top level. */
  movedUp: boolean;
  /** `detachLink`'s `follow` of every detached link. */
  follow: ConditionMap;
}

/**
 * Remove the Blueprints group item by item: each link into it is detached into its entity, the linked items
 * and everything below them are deleted, and the rest move to the top level. Null without a Blueprints group.
 */
export function removeBlueprints(world: WorldTraitLists, entities: readonly Entity[]): BlueprintsRemoval | null {
  const bp = blueprintsGroup(world.traitGroups);
  if (!bp) return null;
  const items = blueprintItemIds(world);
  const gone = new Set<string>();
  const follows: ConditionMap[] = [];
  const entitiesOut = entities.map((entity) => {
    let next = entity;
    for (const link of entity.traitLinks ?? []) {
      if (!items.has(link.originalId)) continue;
      broughtIds(world, link.originalId).forEach((id) => gone.add(id));
      const res = detachLink(world, next, link.id);
      if (res) { next = res.entity; follows.push(res.follow); }
    }
    return next;
  });
  const traits = world.traits.filter((t) => !gone.has(t.id)).map((t) => (t.groupId === bp.id ? { ...t, groupId: null } : t));
  const traitGroups = world.traitGroups
    .filter((g) => g.id !== bp.id && !gone.has(g.id))
    .map((g) => (g.parentId === bp.id ? { ...g, parentId: null } : g));
  const movedUp = [...traits, ...traitGroups].some((item) => items.has(item.id));
  const follow: ConditionMap = (condition) => follows.reduce((c, map) => map(c), condition);
  return { traits, traitGroups, entities: entitiesOut, detached: follows.length, movedUp, follow };
}
