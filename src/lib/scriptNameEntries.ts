/**
 * The entries a Script Name written as text can mean. Text fits every entry with that name, so Find All Uses
 * asks here rather than reading one map.
 */

import type { CodeCardWorld } from './codeWorldLookup';
import { statCodeName } from './statCodeNames';
import { codeDictionaries } from './statCodePlaceholders';
import type { ScriptNameKind } from './statCodeResolver';
import { statCodeOwners, type CodeOwners } from './statCodeTargets';
import { entityTraitNames, worldTraitPlaces } from './statCodeTraits';
import { valuedOptions } from './worldOptions';

/** One entry. A Blueprint and the links and Copies of it count as one, under the Blueprint's id. */
export interface NameEntry {
  kind: ScriptNameKind;
  id: string;
  /** The entity an own stat or trait sits on. */
  entityId?: string;
}

type Named = NameEntry & { name: string };

type Index = ReadonlyMap<ScriptNameKind, ReadonlyMap<string, readonly NameEntry[]>>;

function entriesOf(owners: CodeOwners, world: CodeCardWorld): Named[] {
  const { placeholders, entities } = world;
  const code = (name: string) => statCodeName(name, placeholders);
  const coded = (kind: ScriptNameKind, list: readonly { id: string; name: string }[] = []): Named[] =>
    list.map(({ id, name }) => ({ kind, id, name: code(name) }));
  const ownerWorld = { traits: world.traits, traitGroups: world.traitGroups, entities, items: world.items, options: world.options };
  const openings = [world.worldOverview?.openings, ...entities.map((entity) => entity.openings), ...(world.locations ?? []).map((place) => place.openings)]
    .flatMap((list) => list ?? []);
  const media = Object.values(world.worldOverview?.mediaList ?? {});
  const books = codeDictionaries(world.dictionaries, placeholders);
  return [
    ...owners.statWorld.stats.map((stat): Named => ({ kind: 'stat', id: stat.id, name: owners.codeName(stat.name) })),
    ...owners.all.flatMap(({ entity, stats, linkOf }) => (entity ? stats.filter((stat) => !linkOf.has(stat.id))
      .map((stat): Named => ({ kind: 'stat', id: stat.id, entityId: entity.id, name: owners.codeName(stat.name) })) : [])),
    ...worldTraitPlaces(ownerWorld, placeholders).map(({ id, name }): Named => ({ kind: 'trait', id, name })),
    ...entityTraitNames(ownerWorld, placeholders).flatMap((entity) =>
      entity.traits.map(({ id, name }): Named => ({ kind: 'trait', id, name, entityId: entity.id }))),
    // A Copy reads under its Blueprint's name.
    ...placeholders.map(({ id, blueprintId, name }): Named => ({
      kind: 'placeholder', id: blueprintId ?? id, name: placeholders.find((each) => each.id === blueprintId)?.name ?? name,
    })),
    ...coded('entity', entities),
    ...books.map(({ id, name }): Named => ({ kind: 'dictionary', id, name })),
    ...books.flatMap((book) => (book.entries ?? []).map(({ id, name }): Named => ({ kind: 'dictionaryEntry', id, name }))),
    ...coded('location', world.locations),
    // `options` keys each Option by its name as typed.
    ...valuedOptions(world.options).map(({ id, name }): Named => ({ kind: 'worldOption', id, name })),
    ...coded('item', world.items),
    ...coded('currency', world.currencies),
    ...coded('effect', world.effects),
    ...coded('skill', world.skills),
    ...coded('body', world.bodies),
    ...coded('equipSlot', world.slots),
    ...openings.map(({ id, name }): Named => ({ kind: 'opening', id, name: name?.trim() ?? '' })),
    ...media.map(({ id, name }): Named => ({ kind: 'mediaEntry', id, name })),
    ...media.flatMap((entry) => (entry.kind === 'layered' ? entry.layers.map(({ id, name }): Named => ({ kind: 'layer', id, name })) : [])),
  ];
}

function indexOf(owners: CodeOwners, world: CodeCardWorld): Index {
  const index = new Map<ScriptNameKind, Map<string, NameEntry[]>>();
  const seen = new Set<string>();
  for (const { name, ...entry } of entriesOf(owners, world)) {
    // A linked trait or a Copy repeats its Blueprint's entry.
    const at = JSON.stringify([entry.kind, entry.id, name]);
    if (!name || seen.has(at)) continue;
    seen.add(at);
    let byName = index.get(entry.kind);
    if (!byName) index.set(entry.kind, byName = new Map());
    byName.set(name, [...byName.get(name) ?? [], entry]);
  }
  return index;
}

/** The lookup over one world: every entry of any of `kinds` that reads as `name`. The index builds on the first
 *  question. */
export function nameEntries(world: CodeCardWorld, owners?: CodeOwners): (kinds: readonly ScriptNameKind[], name: string) => NameEntry[] {
  let index: Index | undefined;
  return (kinds, name) => {
    index ??= indexOf(owners ?? statCodeOwners(world), world);
    return kinds.flatMap((kind) => index!.get(kind)?.get(name) ?? []);
  };
}
