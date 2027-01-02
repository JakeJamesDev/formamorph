// Automatic placeholder copies: one reconcile over the world, run at load and after every editor write, so
// every trigger (a trait added, linked or moved; a chip or pin joining an original; a Persona mark) lands
// here and no owner is left without a copy. The same pass is the Detach and drag-to-entity rewrite.

import type { Entity, Placeholder, PlaceholderGroup, PlaceholderPin, Trait, TraitGroup } from '@/types';
import { canBePlayer, resolveOwners, type Owner, type OwnerWorld } from './owners';
import { copyOf, effectiveCopy } from './blueprints';
import { mapChipTexts, mapPins, placeholderValueTexts, readChipTexts, readPins, type PinRecords } from './chipFields';
import { blueprintIds } from './placeholderBlueprints';
import { memoByRecord } from './memoByRecord';
import { directChipTargets, remapPlaceholderIds } from './placeholders';
import { offeredWorldTraits } from './traitTree';
import { randomUUID } from './uuid';

/** What the reconcile reads: the owner world plus the world's own placeholder list with its folders. */
export interface CopyWorld extends OwnerWorld {
  placeholders: readonly Placeholder[];
  placeholderGroups: readonly PlaceholderGroup[];
}

/** The Copies of one Blueprint in `placeholders`, id → stored name, or nothing where it has none. */
export function copyNamesOf(
  placeholders: readonly { id: string; name: string; blueprintId?: string }[], blueprintId: string,
): Record<string, string> | undefined {
  const copies = placeholders.filter((p) => p.blueprintId === blueprintId);
  return copies.length ? Object.fromEntries(copies.map((p) => [p.id, p.name])) : undefined;
}

/** The entities with every Copy of one Blueprint called `name`; the same array when none changes. */
export function renameCopies(entities: Entity[], blueprintId: string, name: string): Entity[] {
  const stale = (p: Placeholder) => p.blueprintId === blueprintId && p.name !== name;
  if (!entities.some((e) => e.placeholders?.some(stale))) return entities;
  return entities.map((e) => (e.placeholders?.some(stale)
    ? { ...e, placeholders: e.placeholders.map((p) => (stale(p) ? { ...p, name } : p)) } : e));
}

/** A copy the author has not edited: no value overrides and no values of its own. Only these are removed. */
export const isUntouchedCopy = (p: Placeholder): boolean => !!p.blueprintId && !p.values.length && !p.valueOverrides;

/** The placeholder ids a trait's text and pins name. A group has text only. */
const traitTargets = memoByRecord((item: Trait | TraitGroup): ReadonlySet<string> => {
  const ids = directChipTargets(readChipTexts('trait', item as Trait));
  for (const pin of readPins('trait', item as Trait)) ids.add(pin.placeholderId);
  return ids;
});

/** The placeholder ids a placeholder's values name, through their chips and their value pins. */
const valueTargets = memoByRecord((p: Placeholder): ReadonlySet<string> => {
  const ids = directChipTargets(readChipTexts('placeholder', p));
  for (const pin of readPins('placeholder', p)) ids.add(pin.placeholderId);
  return ids;
});

/** The placeholder ids an entity's Chip Fields and Pins name, its own placeholders' included. */
const ownTargets = memoByRecord((e: Entity): ReadonlySet<string> => {
  const ownPlaceholders = e.placeholders ?? [];
  const ids = directChipTargets([...readChipTexts('entity', e), ...ownPlaceholders.flatMap(placeholderValueTexts)]);
  for (const pin of readPins('entity', e)) ids.add(pin.placeholderId);
  for (const p of ownPlaceholders) for (const pin of readPins('placeholder', p)) ids.add(pin.placeholderId);
  return ids;
});

/** Copy id → its blueprint id, across every entity, so a chip at another owner's copy still names a blueprint. */
function copyBlueprints(entities: readonly Entity[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of entities) for (const p of e.placeholders ?? []) if (p.blueprintId) out.set(p.id, p.blueprintId);
  return out;
}

/** Why an owner needs a copy: a trait or group on it (or a root one it can play) pins or places the
 *  blueprint; a placeholder it reads reaches it through its values; or a chip in its own text names the copy. */
export type CopyNeed =
  | { kind: 'trait'; item: Trait | TraitGroup }
  | { kind: 'value'; placeholderId: string }
  | { kind: 'own' };

/** The blueprints each entity needs a copy of, as {@link copyNeeds} gives them without the reasons. */
export function neededCopies(world: CopyWorld): Map<string, Set<string>> {
  return new Map([...copyNeeds(world)].map(([id, needs]) => [id, new Set(needs.keys())]));
}

/**
 * Entity id → each blueprint it needs a copy of, with the first reason found. An owner needs every
 * blueprint a trait on it pins or places, its links expanded, and the root traits' when it can be the
 * player; then every blueprint those placeholders reach through their values, read as the owner's own copy
 * where it has one. A chip in the owner's own text, or a pin on its own trait, that names one of its copies
 * keeps that copy needed. Entities that need nothing have no entry.
 */
export function copyNeeds(world: CopyWorld): Map<string, Map<string, CopyNeed>> {
  const blueprints = blueprintIds({ placeholders: [...world.placeholders], placeholderGroups: [...world.placeholderGroups] });
  const out = new Map<string, Map<string, CopyNeed>>();
  if (!blueprints.size) return out;
  const byId = new Map(world.placeholders.map((p) => [p.id, p]));
  const copyBlueprint = copyBlueprints(world.entities);
  const ownerOf = new Map(resolveOwners(world, undefined).owners.map((o) => [o.id, o]));
  const root = offeredWorldTraits(world.traits, world.traitGroups);

  for (const e of world.entities) {
    const ownPlaceholders = e.placeholders ?? [];
    const ownCopyIds = new Set(ownPlaceholders.filter((p) => p.blueprintId).map((p) => p.id));
    // A named id counts as its blueprint's, whether it is the blueprint or a copy of it anywhere.
    const asBlueprint = (id: string): string | undefined => (blueprints.has(id) ? id : copyBlueprint.get(id));
    const needed = new Map<string, CopyNeed>();
    const need = (blueprintId: string, why: CopyNeed) => { if (!needed.has(blueprintId)) needed.set(blueprintId, why); };
    const owner: Owner | undefined = ownerOf.get(e.id);
    const items: (Trait | TraitGroup)[] = [
      ...(owner ? [...owner.traits, ...owner.groups] : []),
      ...(canBePlayer(e) ? [...root.traits, ...root.groups] : []),
    ];
    for (const item of items) for (const id of traitTargets(item)) { const b = asBlueprint(id); if (b) need(b, { kind: 'trait', item }); }
    // The owner's own text and its placeholders' values keep a copy of its own in use.
    for (const id of ownTargets(e)) if (ownCopyIds.has(id)) need(copyBlueprint.get(id)!, { kind: 'own' });
    // What each needed placeholder reaches through its values, as this owner reads it.
    const queue = [...needed.keys()];
    const nested = new Set<string>();
    while (queue.length) {
      const id = queue.pop()!;
      const placeholder = byId.get(id);
      if (!placeholder) continue;
      const mine = copyOf(e, id);
      const readsAs = mine ? effectiveCopy(mine, placeholder) : placeholder;
      for (const target of valueTargets(readsAs)) {
        const b = asBlueprint(target);
        if (b) {
          if (!needed.has(b)) { need(b, { kind: 'value', placeholderId: readsAs.id }); queue.push(b); }
        } else if (byId.get(target)?.ownerId === id && !nested.has(target)) {
          nested.add(target);
          queue.push(target);
        }
      }
    }
    if (needed.size) out.set(e.id, needed);
  }
  return out;
}

/** The pins with each target in `idMap` moved; the same list when none is. */
function remapPins(pins: PlaceholderPin[], idMap: Record<string, string>): PlaceholderPin[] {
  if (!pins.some((p) => idMap[p.placeholderId])) return pins;
  return pins.map((p) => (idMap[p.placeholderId] ? { ...p, placeholderId: idMap[p.placeholderId] } : p));
}

/** The item with its text chips and pins traced through `idMap`; the same object when nothing moved. */
function remapItem<K extends 'trait' | 'traitGroup', T extends PinRecords[K]>(kind: K, item: T, idMap: Record<string, string>): T {
  const texts = mapChipTexts(kind, item, (text) => remapPlaceholderIds(text, idMap));
  return kind === 'trait' ? mapPins('trait', texts as Trait, (pins) => remapPins(pins, idMap)) as T : texts;
}

/**
 * The entities with their copies reconciled: each needed copy present, named after its blueprint with no
 * values of its own; each untouched copy nothing needs removed, an edited one kept; and every owned trait's
 * blueprint chips and pins, or ones at another owner's copy, traced to the owner's copy. The same array when
 * nothing changes, and each untouched entity the same object.
 */
export function syncBlueprintCopies(world: CopyWorld, newId: () => string = randomUUID): Entity[] {
  const needed = neededCopies(world);
  const byId = new Map(world.placeholders.map((p) => [p.id, p]));
  const copyBlueprint = copyBlueprints(world.entities);
  let changed = false;
  const entities = world.entities.map((e): Entity => {
    const neededHere = needed.get(e.id) ?? new Set<string>();
    const before = e.placeholders ?? [];
    const kept = before.filter((p) => !p.blueprintId || neededHere.has(p.blueprintId) || !isUntouchedCopy(p));
    const have = new Set(kept.map((p) => p.blueprintId).filter((id): id is string => !!id));
    const added = [...neededHere].flatMap((id): Placeholder[] => {
      const blueprint = byId.get(id);
      return blueprint && !have.has(id) ? [{ id: newId(), name: blueprint.name, values: [], blueprintId: id }] : [];
    });
    const placeholders = kept.length === before.length && !added.length ? before : [...kept, ...added];

    // An owned trait names its owner's copy, never the blueprint or another owner's copy of it.
    const ownCopy = new Map(placeholders.filter((p) => p.blueprintId).map((p) => [p.blueprintId!, p.id]));
    const idMap: Record<string, string> = {};
    for (const [blueprintId, copyId] of ownCopy) idMap[blueprintId] = copyId;
    for (const [copyId, blueprintId] of copyBlueprint) {
      const mine = ownCopy.get(blueprintId);
      if (mine && mine !== copyId) idMap[copyId] = mine;
    }
    const traits = (e.traits ?? []).map((t) => remapItem('trait', t, idMap));
    const groups = (e.traitGroups ?? []).map((g) => remapItem('traitGroup', g, idMap));
    const sameTraits = traits.every((t, i) => t === e.traits![i]);
    const sameGroups = groups.every((g, i) => g === e.traitGroups![i]);
    if (placeholders === before && sameTraits && sameGroups) return e;
    changed = true;
    const { placeholders: _p, ...rest } = e;
    return {
      ...rest,
      ...(placeholders.length ? { placeholders } : {}),
      ...(sameTraits ? {} : { traits }),
      ...(sameGroups ? {} : { traitGroups: groups }),
    };
  });
  return changed ? entities : world.entities as Entity[];
}
