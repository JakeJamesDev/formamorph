/**
 * What one stat code box can ask the world when a card opens. Bound to the box, so `self` and `owner` name
 * that box's stat and owner. Every record holds what code reads at run time: a Link's or a Copy's Overrides,
 * then its Blueprint.
 */

import type {
  Body, Connection, Currency, Dictionary, Effect, EffectRow, Entity, EntityGroup, GameLocation, Item, ItemModifierRow, ItemStatFacet, ItemTiming, ItemWhenEmpty, Placeholder, Placement, Requirement, Script, ScriptTiming,
  Skill, SkillRow, Slot, Stat, StatGroup, Trait, TraitGroup, ValuedWorldOption,
} from '@/types';
import { idsAt, samplePlacement, type PlacesOf } from './entityPlaces';
import { setupGates, setupWorldOf } from './setupGates';
import { facetLabel } from './inventory/effects';
import { i18n } from '@/i18n/instance';
import { rowAmountShown, rowPerLabel } from './regenUnits';
import { positionedCast } from './entityPresence';
import { sampleStart } from './startingLocation';
import { effectiveCopy } from './blueprints';
import { effectGivers, itemHoldings, skillGivers, type EffectGiver, type ItemHolding, type PlacingValue, type SkillGiver } from './recordSources';
import { entryCapacity } from './bodies';
import { worthText } from './currency';
import { stateWord, whenEmptyOf } from './items';
import { canBePlayer, editorGateInput, resolveOwners, type OwnerWorld } from './owners';
import { playsOnlyWhenPicked } from './entityRelationships';
import { startingGateStats } from './gateStats';
import { pinsTargeting, type PinEditorWorld } from './placeholderPins';
import type { ScriptHomeRef } from './worldScripts';
import type { CodeCardItem } from './codeCards';
import { itemUses } from './codeItemUses';
import { statUses } from './codeStatUses';
import { nameUseOffsets } from './codeNameUses';
import { nameEntries } from './scriptNameEntries';
import { locationGated, textReading, type TextReading } from './codeTextReading';
import type { CodeUse } from './codeUses';
import { blueprintGroupStats, statBlueprintIds } from './statLinks';
import { valuedOptions } from './worldOptions';
import { placeholderPathMap, walkPlaceholderPath } from './statCodePaths';
import { codeDictionaries } from './statCodePlaceholders';
import type { StatOwner, TraitOwner } from './statCodeResolver';
import {
  blueprintTraitRunners, overridesScripts, statCodeOwners, type CodeOwner, type CodeOwners, type EffectScriptsSource, type SkillScriptsSource, type WorldScriptsSource,
  type WorldToolsSource,
} from './statCodeTargets';
import { entityTraitNames, worldTraitPlaces } from './statCodeTraits';
import { clauseText, conditionClauses, gateTrees, type ClauseHost } from './traitGates';
import { openingPickGroups } from './testBench/openingPick';
import type { LensWorld } from './testBench/lens';
import { traitStatRows } from '@/lib/traitRows';

/** Where an item no single entity owns lives: global scope, the world's placeholder tree, or under Blueprints. */
export type CodeItemScope = 'global' | 'world' | 'blueprint';

/** How many entries of one list share a record's name. */
export interface SameName {
  count: number;
  /** Set where only play can decide which entry a map key reads: each entry's item. The card then shows no details. */
  playDecides?: readonly CodeCardItem[];
}

/** Absent where no other entry has the name. */
export interface Named {
  sameName?: SameName;
}

/** The {@link Named} half of a record that stands for one of `entries`. Pass `clashItem` where play decides which one. */
export function sharedName<T>(entries: readonly T[], clashItem?: (entry: T) => CodeCardItem): Named {
  if (entries.length < 2) return {};
  return { sameName: { count: entries.length, ...(clashItem ? { playDecides: entries.map(clashItem) } : {}) } };
}

/** A stat as a card shows it. */
export interface CodeStatRecord extends Named {
  /** Null where the route reaches several unrelated stats, so only their owners show (Q34). */
  stat: Stat | null;
  /** Set for a global stat and a Blueprint box's own stats. */
  scope?: Extract<CodeItemScope, 'global' | 'blueprint'>;
  /** The entity, each playable entity the route reaches, or the entities that run a Blueprint box. Empty for a global stat. */
  owners: readonly string[];
  /** The entity that owns the stat. Absent for a global or Blueprint stat. */
  entityId?: string;
}

/** A trait as a card shows it: the owner's effective trait and its rows already worded. */
export interface CodeTraitRecord extends Named {
  trait: Trait;
  /** Set for a global trait, which no entity owns. */
  scope?: Extract<CodeItemScope, 'global'>;
  /** The entity that owns the trait. Absent for a global trait or one a Link brings. */
  entityId?: string;
  /** Each Requirement's Conditions, in the gate Requirements' wording. */
  requires: readonly (readonly string[])[];
  /** Each stat change and stat switch, as "Stamina max +10" or "Fatigue off". */
  changes: readonly string[];
  /** **You**, then each entity whose tree has the trait; on a route over several entities, the reached owners. */
  owners: readonly string[];
}

/** A placeholder as a card shows it: a Copy laid over its Blueprint. */
export interface CodePlaceholderRecord {
  placeholder: Placeholder;
  /** Set for a world placeholder, which no entity or dictionary owns. */
  scope?: Extract<CodeItemScope, 'world'>;
  /** The entity or dictionary that owns it, or on a route over several entities, the ones it reaches that own it.
   *  Empty for a placeholder in the world's tree. */
  owners: readonly string[];
  /** The parent placeholder of a nested placeholder (Q7). */
  parent?: string;
  /** Each Pin on it in precedence order, as "Trait: Brave: calm". */
  pins: readonly string[];
}

/** A route over several entities whose owners have different items, so only the owners show (Q37). */
export interface CodeOwnersRecord {
  trait?: null;
  placeholder?: null;
  owners: readonly string[];
}

/** One entity a placeholder route over several entities reaches, and what it owns there. */
export interface CodePlaceholderOwner {
  entityId: string;
  placeholder: Placeholder;
}

export interface CodeEntityRecord extends Named {
  entity: Entity;
  stats: readonly string[];
  traits: readonly string[];
  placeholders: readonly string[];
}

export interface CodeDictionaryRecord extends Named {
  dictionary: Dictionary;
  placeholders: readonly string[];
}

export interface CodeLocationRecord extends Named {
  location: GameLocation;
  /** The entities placed at the location, by code name. */
  present: readonly string[];
}

export interface CodeOptionRecord extends Named {
  option: ValuedWorldOption;
}

/** The stat that backs a Currency: a global or Blueprint stat, or one an entity owns. */
export type CodeCurrencyStat = { name: string } & ({ scope: 'global' | 'blueprint' } | { owner: string });

export interface CodeCurrencyRecord extends Named {
  currency: Currency;
  /** The world's first Currency, which a new item takes. */
  isDefault: boolean;
  /** Absent where the Currency has no stat the world still holds. */
  stat?: CodeCurrencyStat;
  /** Each item that backs it and still exists, with its worth. */
  items: readonly { name: string; worth: number }[];
}

export interface CodeBodyRecord extends Named {
  body: Body;
  /** The world's first Body, which an unpicked one reads. */
  isDefault: boolean;
  /** Each Slot the Body has that still exists. */
  slots: readonly SlotCapacity[];
}

export interface CodeSlotRecord extends Named {
  slot: Slot;
  /** Each Body that has the Slot, under the Body's name. */
  bodies: readonly SlotCapacity[];
  /** The items whose slot rule names the Slot. */
  items: readonly string[];
}

export interface SlotCapacity {
  name: string;
  capacity: number;
}

/** Who gives or holds a record, by code name. `owner` is the entity of an own trait or an overriding link. */
export interface CodeSource {
  /** `you` is the player, who has no name. */
  kind: 'item' | 'skill' | 'trait' | 'effect' | 'entity' | 'location' | 'you';
  name: string;
  owner?: string;
  deleted?: true;
  /** The World Option value that places an item on this holder. */
  option?: { name: string; value: string };
}

export interface CodeItemRecord extends Named {
  item: Item;
  /** Absent without a Value and a Currency. */
  value?: string;
  /** The names of the slots it fits that still exist. */
  slots: readonly string[];
  /** Set where Uses is. */
  whenEmpty?: { kind: ItemWhenEmpty['kind']; item?: string; state?: string };
  requires: readonly (readonly string[])[];
  /** Each row with when it acts, worded. */
  changes: readonly { when: ItemTiming; text: string }[];
  /** The player, entities and locations that have it in a new game, once each. */
  sources: readonly CodeSource[];
}

export interface CodeSkillRecord extends Named {
  skill: Skill;
  /** Absent when free, or where the stat is gone. */
  cost?: { amount: number; stat: string };
  requires: readonly (readonly string[])[];
  /** Each result row worded, in order. */
  results: readonly string[];
  /** Each entity that has it, and each item, Effect and trait that gives it, once each. */
  sources: readonly CodeSource[];
}

export interface CodeEffectRecord extends Named {
  effect: Effect;
  /** Each row as the card says it, such as "Vigor max +10" or "Trait Brave". */
  changes: readonly string[];
  /** Each item, Skill and trait that gives it, once each. */
  sources: readonly CodeSource[];
}

/** The record a held script belongs to, which its `self` reads. */
export type CodeHeldRef = { kind: 'item' | 'effect' | 'skill'; id: string };

/** The record a script's home holds it on, for the homes that hold their own scripts. */
export function heldRefOf(home: ScriptHomeRef): CodeHeldRef | undefined {
  switch (home.kind) {
    case 'item': return { kind: 'item', id: home.itemId };
    case 'effect': return { kind: 'effect', id: home.effectId };
    case 'skill': return { kind: 'skill', id: home.skillId };
    default: return undefined;
  }
}

/** That record's card facts. */
export type CodeHeldRecord =
  | { kind: 'item'; record: CodeItemRecord }
  | { kind: 'effect'; record: CodeEffectRecord }
  | { kind: 'skill'; record: CodeSkillRecord };

/** What `owner` holds in the box. */
export type CodeOwnerRecord =
  | { kind: 'empty' }
  | { kind: 'entity'; entity: CodeEntityRecord }
  | { kind: 'blueprint'; owners: readonly string[] };

export interface CodeWorldLookup {
  /** Which card a name written as text gets. Undefined without the world's lists. */
  text(name: Parameters<typeof textReading>[1]): TextReading | undefined;
  /** The stat the box belongs to. */
  self(): CodeStatRecord & { stat: Stat };
  /** Null in an owned box whose entity the world no longer has. */
  owner(): CodeOwnerRecord | null;
  /** The ids of the entities `owner` holds across the box's runs: the entity, or each owner. */
  ownerEntityIds(): readonly string[];
  /** The stat `key` names on `owner`'s map, or null where the map has no such stat. */
  stat(owner: StatOwner, key: string): CodeStatRecord | null;
  /** On a route over several entities, the trait every owner shares, or only the owners (Q37). */
  trait(owner: TraitOwner, key: string): CodeTraitRecord | CodeOwnersRecord | null;
  /** Each owner's trait, for a route that reaches several entities. */
  traits(owner: TraitOwner, key: string): CodeTraitRecord[];
  placeholder(placeholder: Placeholder): CodePlaceholderRecord | null;
  /** The placeholder every owner shares, one Copy or the Blueprint of all, or only the owners (Q37). */
  ownedPlaceholder(reached: readonly CodePlaceholderOwner[]): CodePlaceholderRecord | CodeOwnersRecord | null;
  entity(key: string): CodeEntityRecord | null;
  dictionary(key: string): CodeDictionaryRecord | null;
  /** The location `location.move` resolves by id or code name, or with `mapKey`, the one a `locations` key reads. */
  location(key: string, mapKey?: boolean): CodeLocationRecord | null;
  /** The World Option `options` keys as `key`. */
  option(key: string): CodeOptionRecord | null;
  /** The Currency `currencies` keys as `key`. */
  currency(key: string): CodeCurrencyRecord | null;
  /** The first Body named `key`, which is the one play assigns. */
  body(key: string): CodeBodyRecord | null;
  /** The first Slot named `key`. */
  equipSlot(key: string): CodeSlotRecord | null;
  /** The Effect `effects` keys as `key`. */
  effect(key: string): CodeEffectRecord | null;
  /** The item `items` keys as `key`. */
  item(key: string): CodeItemRecord | null;
  /** The Skill `skills` keys as `key`. */
  skill(key: string): CodeSkillRecord | null;
  /** The record the box's `self` reads, where the box is a held script's. */
  heldSelf(): CodeHeldRecord | null;
  /** The placeholder `self.placeholders` reaches by `path` in an item's box, and how many share its name. */
  heldPlaceholder(path: readonly string[]): { record: CodePlaceholderRecord; count: number } | null | undefined;
  /** The entities the player can play. */
  persona(): readonly string[];
  /** Every box and line whose code reaches the item. */
  uses(item: CodeCardItem): CodeUse[];
}

/** Whose code a box holds: an entity's own stat or Link, or a Blueprint stat. */
export type CodeBoxOwner = { kind: 'entity'; entityId: string } | { kind: 'blueprint' };

export interface CodeBox {
  /** Null for a global stat. */
  owner: CodeBoxOwner | null;
  timing: ScriptTiming;
  /** The box's stat under its code name, as the editor holds it now. */
  self: Stat;
  /** A trait box's trait. A Blueprint trait's owners are the entities whose links run its scripts. */
  traitId?: string;
  /** A held script's record. */
  held?: CodeHeldRef;
}

/** A trait box's `self` in a lookup that takes a stat: nothing reads it as one, since a trait's `self` card is
 *  the trait's own. */
export const traitBoxSelf = (id: string, name: string): Stat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 0, regen: 0, descriptors: [] });

/** The authored world a stat code box's cards read. */
export interface CodeCardWorld extends PinEditorWorld, WorldScriptsSource, WorldToolsSource {
  traits: readonly Trait[];
  traitGroups: readonly TraitGroup[];
  entities: readonly Entity[];
  entityGroups?: readonly EntityGroup[];
  statGroups?: readonly StatGroup[];
  dictionaries?: readonly Dictionary[];
  /** Absent ⇒ none. */
  locations?: readonly GameLocation[];
  /** Absent ⇒ none. */
  currencies?: readonly Currency[];
  /** Absent ⇒ none. */
  connections?: readonly Connection[];
  /** The authored items a Requires line can name, with the scripts Find All Uses reads. Absent ⇒ none. */
  items?: readonly (Item & { scripts?: Script[] })[];
  /** The Effects a card describes, with the scripts Find All Uses reads. Absent ⇒ none. */
  effects?: readonly Effect[];
  effectGroups?: EffectScriptsSource['effectGroups'];
  /** The Skills whose scripts Find All Uses reads. Absent ⇒ none. */
  skills?: readonly Skill[];
  skillGroups?: SkillScriptsSource['skillGroups'];
  /** Where the items start and what wears them, which the Present row's gates read. Absent ⇒ none. */
  placements?: readonly Placement[];
  slots?: readonly Slot[];
  bodies?: readonly Body[];
  /** The World Options a Requires line or a card can name. Absent ⇒ none. */
  options?: OwnerWorld['options'];
  /** The world's own Openings, which an Opening Condition's line names. Absent ⇒ none. */
  worldOverview?: LensWorld['worldOverview'];
}

/** Each box's lookup over `world`. The world's owners resolve once, on the first card any box opens. */
export function statBoxLookups(world: CodeCardWorld): (box: CodeBox) => CodeWorldLookup {
  let owners: CodeOwners | undefined;
  const ownersOf = () => (owners ??= statCodeOwners(world));
  return (box) => lazyLookup(() => statBoxLookup(ownersOf(), box, world));
}

const unnamedEntity = (): string => i18n.t(($) => $.game.codeWorldLookup.unnamedEntity);

/** A lookup that builds on its first question, so a box no card opens on never resolves the world. */
export function lazyLookup(make: () => CodeWorldLookup): CodeWorldLookup {
  let made: CodeWorldLookup | undefined;
  const at = () => (made ??= make());
  return {
    text: (name) => at().text(name),
    self: () => at().self(),
    owner: () => at().owner(),
    ownerEntityIds: () => at().ownerEntityIds(),
    stat: (owner, key) => at().stat(owner, key),
    trait: (owner, key) => at().trait(owner, key),
    traits: (owner, key) => at().traits(owner, key),
    placeholder: (placeholder) => at().placeholder(placeholder),
    ownedPlaceholder: (reached) => at().ownedPlaceholder(reached),
    entity: (key) => at().entity(key),
    dictionary: (key) => at().dictionary(key),
    location: (key, mapKey) => at().location(key, mapKey),
    option: (key) => at().option(key),
    currency: (key) => at().currency(key),
    body: (key) => at().body(key),
    equipSlot: (key) => at().equipSlot(key),
    effect: (key) => at().effect(key),
    item: (key) => at().item(key),
    skill: (key) => at().skill(key),
    heldSelf: () => at().heldSelf(),
    heldPlaceholder: (path) => at().heldPlaceholder(path),
    persona: () => at().persona(),
    uses: (item) => at().uses(item),
  };
}

/** A trait's change line on a stat the world no longer holds. */
function missingStatChange(facet: ItemStatFacet, amount: string, per: string): string {
  switch (facet) {
    case 'value': return i18n.t(($) => $.game.codeWorldLookup.missingStatChange.value, { amount, per });
    case 'min': return i18n.t(($) => $.game.codeWorldLookup.missingStatChange.min, { amount, per });
    case 'max': return i18n.t(($) => $.game.codeWorldLookup.missingStatChange.max, { amount, per });
    case 'regen': return i18n.t(($) => $.game.codeWorldLookup.missingStatChange.regen, { amount, per });
  }
}

const signedAmount = (n: number, unit: string) => (n < 0 ? `−${-n}${unit}` : `+${n}${unit}`);

/** Everything trait, placeholder, entity and dictionary cards read, built once per lookup. */
function cardIndex(owners: CodeOwners, world: CodeCardWorld) {
  const { placeholders } = world;
  const ownerWorld: OwnerWorld = { traits: world.traits, traitGroups: world.traitGroups, entities: world.entities, items: world.items, options: world.options };
  const named = new Map(entityTraitNames(ownerWorld, placeholders).map((entity) => [entity.id, entity]));
  const ownerById = new Map(resolveOwners(ownerWorld, undefined).owners.map((owner) => [owner.id, owner]));
  // A location's "Present" row: the cast a new game with no persona places there.
  let sample: { cast: Entity[]; placesOf: PlacesOf } | undefined;
  const samplePresent = () => {
    if (sample) return sample;
    const locations = world.locations ?? [];
    const cast = positionedCast([...world.entities], undefined);
    const sampled = setupGates(setupWorldOf(world), { persona: { source: 'none' }, optionValues: undefined, library: [], opening: null }).sample();
    const placesOf = samplePlacement(cast, { locations, connections: world.connections ?? [] }, sampleStart(locations)?.id, sampled.pick, sampled.at);
    return (sample = { cast, placesOf });
  };
  const openings = openingPickGroups({
    traits: [...world.traits], traitGroups: [...world.traitGroups], entities: [...world.entities],
    entityGroups: world.entityGroups && [...world.entityGroups], dictionaries: world.dictionaries && [...world.dictionaries],
    locations: [...world.locations ?? []], placeholders: [...placeholders], stats: [...world.stats ?? []],
    statGroups: world.statGroups && [...world.statGroups], options: world.options && [...world.options], worldOverview: world.worldOverview,
  });
  const gate = editorGateInput({ ...ownerWorld, openings }, startingGateStats({ stats: world.stats, statGroups: world.statGroups, entities: world.entities }));
  const clausesOf = conditionClauses(gate);
  const worldPlaces = worldTraitPlaces(ownerWorld, placeholders);
  const map = placeholderPathMap({ list: placeholders, owners: world.placeholderOwners });
  const books = codeDictionaries(world.dictionaries, placeholders);
  const stats = new Map([...owners.statWorld.stats, ...world.entities.flatMap((entity) => entity.stats ?? [])].map((stat) => [stat.id, stat]));

  const statName = (id: string): string | undefined => {
    const stat = stats.get(id);
    return stat ? owners.codeName(stat.name) : undefined;
  };
  const statChange = (row: Parameters<typeof rowAmountShown>[0] & { statId: string; facet: ItemStatFacet }): string => {
    const unit = stats.get(row.statId)?.type === 'percentage' ? '%' : '';
    const name = statName(row.statId);
    const amount = signedAmount(rowAmountShown(row), unit);
    const per = rowPerLabel(row);
    return name === undefined ? missingStatChange(row.facet, amount, per)
      : i18n.t(($) => $.game.codeWorldLookup.change, { stat: facetLabel(row.facet, name), amount, per });
  };
  const changesOf = (trait: Trait): string[] => traitStatRows(trait).map(statChange);
  const allTraits = () => [...world.traits, ...world.entities.flatMap((entity) => entity.traits ?? [])];
  /** An Effect's or item's row as its card says it. A gone trait, Effect, Skill or body is left out; a gone stat
   *  reads as on a trait card. */
  const rowChange = (row: EffectRow | ItemModifierRow): string[] => {
    const named = (list: readonly { id: string; name: string }[], id: string) => {
      const found = list.find((each) => each.id === id);
      return found && owners.codeName(found.name);
    };
    switch (row.kind) {
      case 'stat': return [statChange(row)];
      case 'trait': {
        const name = named(allTraits(), row.traitId);
        return name ? [i18n.t(($) => $.game.codeCards.sources.trait, { name })] : [];
      }
      case 'effect': {
        const name = named(world.effects ?? [], row.effectId);
        return name ? [i18n.t(($) => $.game.codeCards.sources.effect, { name })] : [];
      }
      case 'skill': {
        const name = named(world.skills ?? [], row.skillId);
        return name ? [i18n.t(($) => $.game.codeCards.sources.skill, { name })] : [];
      }
      case 'body': {
        if (row.pick?.kind === 'none') return [i18n.t(($) => $.game.codeCards.noBody)];
        const name = row.pick && named(world.bodies ?? [], row.pick.id);
        return name ? [i18n.t(($) => $.game.codeCards.bodyChange, { name })] : [];
      }
    }
  };
  const sourceOf = (giver: EffectGiver | SkillGiver): CodeSource & { id: string } => {
    switch (giver.kind) {
      case 'entity': return { kind: 'entity', id: giver.entity.id, name: owners.codeName(giver.entity.name) };
      case 'effect': return { kind: 'effect', id: giver.effect.id, name: owners.codeName(giver.effect.name) };
      case 'item': return { kind: 'item', id: giver.item.id, name: owners.codeName(giver.item.name) };
      case 'skill': return { kind: 'skill', id: giver.skill.id, name: owners.codeName(giver.skill.name) };
      case 'trait': return { kind: 'trait', id: giver.trait.id, name: owners.codeName(giver.trait.name), ...(giver.entity && { owner: owners.codeName(giver.entity.name) }) };
      case 'linkedTrait': {
        const name = allTraits().find((trait) => trait.id === giver.traitId)?.name;
        return {
          kind: 'trait', id: giver.traitId, owner: owners.codeName(giver.entity.name),
          ...(name === undefined ? { name: '', deleted: true as const } : { name: owners.codeName(name) }),
        };
      }
    }
  };
  /** Each giver once, however many of its rows give it. */
  const sourcesOf = (givers: readonly (EffectGiver | SkillGiver)[]): CodeSource[] => {
    const found = new Map(givers.map((giver) => {
      const source = sourceOf(giver);
      const holder = giver.kind === 'trait' || giver.kind === 'linkedTrait' ? giver.entity?.id ?? '' : '';
      return [`${source.kind}:${source.id}:${holder}`, source] as const;
    }));
    return [...found.values()].map(({ kind, name, owner, deleted }) => ({ kind, name, ...(owner !== undefined && { owner }), ...(deleted && { deleted }) }));
  };
  const effectRecord = (effect: Effect): CodeEffectRecord => ({
    effect,
    changes: (effect.modifiers ?? []).flatMap(rowChange),
    sources: sourcesOf(effectGivers(effect.id, world)),
  });
  const requirementClauses = (requirements: readonly Requirement[] | undefined, host: ClauseHost): string[][] =>
    (requirements ?? []).map((requirement) => requirement.all.map((condition) => clauseText(clausesOf(condition, { host }))));
  const placingText = (value: PlacingValue): string =>
    (typeof value === 'object' ? i18n.t(($) => $.game.codeCards.sources.unnamedValue, { number: value.place }) : String(value));
  /** Each holder that still exists, once per World Option value. */
  const holdersOf = (holdings: readonly ItemHolding[]): CodeSource[] => [...new Map(holdings.flatMap(({ placement: { where }, option }) => {
    const host = where.kind === 'you' ? undefined
      : (where.kind === 'entity' ? world.entities : world.locations ?? []).find((each) => each.id === where.id);
    if (where.kind !== 'you' && !host) return [];
    const source: CodeSource = {
      kind: where.kind, name: host ? owners.codeName(host.name) : '',
      ...(option && { option: { name: option.option.name, value: placingText(option.value) } }),
    };
    return [[`${where.kind}:${host?.id ?? ''}:${option?.option.id ?? ''}:${option ? placingText(option.value) : ''}`, source] as const];
  })).values()];
  const itemRecord = (item: Item): CodeItemRecord => {
    const currencies = (world.currencies ?? []).map((currency) => ({ ...currency, name: owners.codeName(currency.name) }));
    const names = (world.items ?? []).map((each) => ({ ...each, name: owners.codeName(each.name) }));
    const value = worthText(item, currencies, names);
    const empty = item.uses === undefined ? undefined : whenEmptyOf(item);
    const becomes = empty?.kind === 'becomes' ? names.find((each) => each.id === empty.itemId)?.name : undefined;
    const state = empty?.kind === 'changesState' ? stateWord(empty.state) : undefined;
    return {
      item,
      ...(value !== null && { value }),
      slots: (item.slotRule?.slotIds ?? []).flatMap((id) => {
        const slot = world.slots?.find((each) => each.id === id);
        return slot?.name ? [owners.codeName(slot.name)] : [];
      }),
      ...(empty && { whenEmpty: { kind: empty.kind, ...(becomes && { item: becomes }), ...(state && { state }) } }),
      requires: requirementClauses(item.equipRequires, { kind: 'item' }),
      changes: (item.modifiers ?? []).flatMap((row) => rowChange(row).map((text) => ({ when: row.when, text }))),
      sources: holdersOf(itemHoldings(item.id, { placements: world.placements, options: world.options })),
    };
  };
  /** A result row in short: a scaled one as its base amount and "scaled". A gone Effect leaves its row out. */
  const skillResult = (row: SkillRow): string[] => {
    const effectName = (id: string) => {
      const effect = world.effects?.find((each) => each.id === id);
      return effect && owners.codeName(effect.name);
    };
    const scaled = (text: string, isScaled: boolean) => (isScaled ? i18n.t(($) => $.game.codeCards.results.scaled, { result: text }) : text);
    switch (row.kind) {
      case 'stat': {
        const amount = row.scale ? Math.abs(row.amount) * (row.scale.direction === 'lower' ? -1 : 1) : row.amount;
        return [scaled(statChange({ ...row, amount }), !!row.scale)];
      }
      case 'effect': {
        const name = effectName(row.effectId);
        return name ? [scaled(i18n.t(($) => $.game.codeCards.sources.effect, { name }), !!row.scale)] : [];
      }
      case 'removeEffects': {
        if (row.pick.kind === 'tag') {
          const { tag } = row.pick;
          return [i18n.t(($) => $.game.codeCards.results.removeTag, { tag })];
        }
        const name = effectName(row.pick.effectId);
        return name ? [i18n.t(($) => $.game.codeCards.results.removeEffect, { name })] : [];
      }
    }
  };
  const skillRecord = (skill: Skill): CodeSkillRecord => {
    const stat = skill.cost && statName(skill.cost.statId);
    return {
      skill,
      ...(skill.cost && stat !== undefined && { cost: { amount: skill.cost.amount, stat } }),
      requires: requirementClauses(skill.requires, { kind: 'skill' }),
      results: (skill.rows ?? []).flatMap((row) => skillResult(row).map((text) => (
        row.on === 'user' && skill.target !== 'self' ? i18n.t(($) => $.game.codeCards.results.onUser, { result: text }) : text
      ))),
      sources: sourcesOf(skillGivers(skill.id, world)),
    };
  };
  /** The record `key` names in `list` by code name, a later one winning. */
  const keyed = <T extends { name: string }, R>(list: readonly T[] | undefined, key: string, record: (entry: T) => R): (R & Named) | null => {
    const same = (list ?? []).filter((entry) => owners.codeName(entry.name) === key);
    const entry = same.at(-1);
    return entry ? { ...record(entry), ...sharedName(same) } : null;
  };
  const nameOf = (entityId: string) => named.get(entityId)?.name || unnamedEntity();
  // The help AI reads fixed-mode clauses (Q7), so an unnamed host reads as the English “this entity”.
  const traitRecord = (trait: Trait, entityId?: string): CodeTraitRecord => ({
    trait,
    ...(entityId ? { entityId } : {}),
    requires: requirementClauses(trait.requires, entityId ? { kind: 'entity', id: entityId, name: named.get(entityId)?.name ?? '' } : { kind: 'world' }),
    changes: changesOf(trait),
    // Entity owners only: global scope holds a Blueprint trait too, and is never an owner (Q8).
    owners: gateTrees(gate).flatMap((owner) => (owner.id !== null && owner.traits.some((held) => held.id === trait.id) ? [nameOf(owner.id)] : [])),
  });
  const currencyStat = (id: string): CodeCurrencyStat | undefined => {
    const name = statName(id);
    if (name === undefined) return undefined;
    if (owners.statWorld.stats.some((stat) => stat.id === id)) {
      return { name, scope: statBlueprintIds({ stats: owners.statWorld.stats, statGroups: world.statGroups ?? [] }).has(id) ? 'blueprint' : 'global' };
    }
    const holder = world.entities.find((entity) => entity.stats?.some((stat) => stat.id === id));
    return holder && { name, owner: owners.codeName(holder.name) };
  };
  const placeholderNames = (ownerId: string) => map.owners.get(ownerId)?.children.map((child) => child.name) ?? [];

  return {
    entityName: nameOf,
    entries: nameEntries(world, owners),
    traitHolders: (traitId: string) => [...named].flatMap(([id, entity]) => (entity.traits.some((trait) => trait.id === traitId) ? [id] : [])),
    /** The one placeholder `held` reads: the same one, or the Blueprint every Copy in it shares. */
    sharedPlaceholder(held: readonly Placeholder[]): Placeholder | null {
      const [first] = held;
      if (held.every((placeholder) => placeholder.id === first.id)) return first;
      const family = (placeholder: Placeholder) => placeholder.blueprintId ?? placeholder.id;
      if (!held.every((placeholder) => family(placeholder) === family(first))) return null;
      return placeholders.find((candidate) => candidate.id === family(first)) ?? null;
    },
    worldTrait(key: string): CodeTraitRecord | null {
      // Play keys world traits in list order, which a drag in the tab doesn't change.
      const ids = new Set(worldPlaces.filter((place) => place.name === key).map((place) => place.id));
      const same = world.traits.filter((candidate) => ids.has(candidate.id));
      const trait = same.at(-1);
      return trait ? { ...traitRecord(trait), scope: 'global' as const, ...sharedName(same) } : null;
    },
    /** The trait `key` names in one entity's set, owned or linked. */
    entityTrait(entityId: string, key: string): CodeTraitRecord | null {
      const same = named.get(entityId)?.traits.filter((candidate) => candidate.name === key) ?? [];
      const place = same.at(-1);
      const owner = ownerById.get(entityId);
      const trait = place && owner?.traits.find((candidate) => candidate.id === place.id);
      if (!trait) return null;
      const owned = owner?.entity?.traits?.some((candidate) => candidate.id === trait.id);
      return { ...traitRecord(trait, owned ? entityId : undefined), ...sharedName(same) };
    },
    /** `reached` replaces the placeholder's own owner on a route over several entities. */
    placeholder(placeholder: Placeholder, reached?: readonly string[]): CodePlaceholderRecord {
      const blueprint = placeholder.blueprintId ? placeholders.find((candidate) => candidate.id === placeholder.blueprintId) : undefined;
      const effective = blueprint ? effectiveCopy(placeholder, blueprint) : placeholder;
      const home = world.placeholderOwners?.get(placeholder.id);
      const parent = placeholder.ownerId ? placeholders.find((candidate) => candidate.id === placeholder.ownerId) : undefined;
      const valueText = (valueId: string | undefined, value: string) => effective.values.find((v) => v.id === valueId)?.text ?? value;
      const owned = reached ?? (home ? [owners.codeName(home.name)] : []);
      return {
        placeholder: effective,
        ...(!reached && !home ? { scope: 'world' as const } : {}),
        owners: owned,
        ...(parent ? { parent: owners.codeName(parent.name) } : {}),
        pins: pinsTargeting(world, placeholder.id).map((row) => `${row.label}: ${valueText(row.pin.valueId, row.pin.value)}`),
      };
    },
    /** The trait and placeholder names one entity's maps hold. */
    entityNames(entityId: string): Pick<CodeEntityRecord, 'traits' | 'placeholders'> {
      return { traits: named.get(entityId)?.traits.map((trait) => trait.name) ?? [], placeholders: placeholderNames(entityId) };
    },
    dictionary(key: string): CodeDictionaryRecord | null {
      const same = books.filter((book) => book.name === key);
      const id = same.at(-1)?.id;
      const dictionary = world.dictionaries?.find((book) => book.id === id);
      return dictionary ? { dictionary, placeholders: placeholderNames(dictionary.id), ...sharedName(same) } : null;
    },
    /** `options` keys each Option by its name as typed, a later one winning. */
    option(key: string): CodeOptionRecord | null {
      const same = valuedOptions(world.options).filter((option) => option.name === key);
      const option = same.at(-1);
      return option ? { option, ...sharedName(same) } : null;
    },
    /** `effects` keys each Effect by code name, a later one winning. */
    effect: (key: string): CodeEffectRecord | null => keyed(world.effects, key, effectRecord),
    item: (key: string): CodeItemRecord | null => keyed(world.items, key, itemRecord),
    skill: (key: string): CodeSkillRecord | null => keyed(world.skills, key, skillRecord),
    held({ kind, id }: CodeHeldRef): CodeHeldRecord | null {
      switch (kind) {
        case 'item': {
          const item = world.items?.find((each) => each.id === id);
          return item ? { kind, record: itemRecord(item) } : null;
        }
        case 'effect': {
          const effect = world.effects?.find((each) => each.id === id);
          return effect ? { kind, record: effectRecord(effect) } : null;
        }
        case 'skill': {
          const skill = world.skills?.find((each) => each.id === id);
          return skill ? { kind, record: skillRecord(skill) } : null;
        }
      }
    },
    /** The placeholder `path` walks to from the item's own node, and how many of its siblings share the name. */
    itemPlaceholder(itemId: string, path: readonly string[]): { placeholder: Placeholder; count: number } | null {
      const start = map.owners.get(itemId);
      const name = path.at(-1);
      if (!start || name === undefined) return null;
      const { node, rest } = walkPlaceholderPath(map, path, start);
      if (rest.length || !node?.placeholder) return null;
      const above = path.length > 1 ? walkPlaceholderPath(map, path.slice(0, -1), start).node : start;
      return { placeholder: node.placeholder, count: above?.children.filter((child) => child.name === name).length ?? 1 };
    },
    body(key: string): CodeBodyRecord | null {
      const list = world.bodies ?? [];
      const same = list.filter((body) => owners.codeName(body.name) === key);
      const body = same[0];
      if (!body) return null;
      const slots = body.entries.flatMap((entry) => {
        const slot = world.slots?.find((each) => each.id === entry.slotId);
        return slot?.name ? [{ name: owners.codeName(slot.name), capacity: entryCapacity(entry) }] : [];
      });
      return { body, isDefault: list[0].id === body.id, slots, ...sharedName(same) };
    },
    equipSlot(key: string): CodeSlotRecord | null {
      const same = (world.slots ?? []).filter((slot) => owners.codeName(slot.name) === key);
      // Only `equip` gets this far with an id, and it reads a name first.
      const slot = same[0] ?? world.slots?.find((candidate) => candidate.id === key);
      if (!slot) return null;
      const bodies = (world.bodies ?? []).filter((body) => body.name).flatMap((body) => body.entries.filter((entry) => entry.slotId === slot.id)
        .map((entry) => ({ name: owners.codeName(body.name), capacity: entryCapacity(entry) })));
      const items = (world.items ?? []).filter((item) => item.name && item.slotRule?.slotIds.includes(slot.id)).map((item) => owners.codeName(item.name));
      return { slot, bodies, items, ...sharedName(same) };
    },
    currency(key: string): CodeCurrencyRecord | null {
      const list = world.currencies ?? [];
      const same = list.filter((currency) => owners.codeName(currency.name) === key);
      const currency = same.at(-1);
      if (!currency) return null;
      const { backing } = currency;
      const stat = backing.kind === 'stat' ? currencyStat(backing.statId) : undefined;
      const items = backing.kind !== 'items' ? [] : backing.items.flatMap(({ itemId, worth }) => {
        const item = world.items?.find((candidate) => candidate.id === itemId);
        return item ? [{ name: owners.codeName(item.name), worth }] : [];
      });
      return { currency, isDefault: list[0].id === currency.id, ...(stat && { stat }), items, ...sharedName(same) };
    },
    /** A map key reads the later of two names. `location.move` takes the id first, then the first of two names. */
    location(key: string, mapKey?: boolean): CodeLocationRecord | null {
      const places = world.locations ?? [];
      const same = places.filter((place) => owners.codeName(place.name) === key);
      const idMatch = mapKey ? undefined : places.find((place) => place.id === key);
      const location = idMatch ?? (mapKey ? same.at(-1) : same[0]);
      if (!location) return null;
      const shared = idMatch ? {} : sharedName(same, locationGated(places, location.id) ? (place) => ({ kind: 'location', locationId: place.id }) : undefined);
      const { cast, placesOf } = samplePresent();
      const byId = new Map(cast.map((entity) => [entity.id, entity]));
      const present = idsAt(location.id, cast, placesOf).map((id) => owners.codeName(byId.get(id)!.name));
      return { location, present, ...shared };
    },
  };
}

type CardIndex = ReturnType<typeof cardIndex>;
const cardIndexes = new WeakMap<CodeCardWorld, WeakMap<CodeOwners, CardIndex>>();

/** One index per world and owners, so a scan that binds a lookup to every box builds it once. */
function sharedCardIndex(owners: CodeOwners, world: CodeCardWorld): CardIndex {
  let byOwners = cardIndexes.get(world);
  if (!byOwners) cardIndexes.set(world, byOwners = new WeakMap());
  let index = byOwners.get(owners);
  if (!index) byOwners.set(owners, index = cardIndex(owners, world));
  return index;
}

/** A lookup over `owners`, bound to `box`. Without `world`, cards on traits, placeholders and dictionaries
 *  get no World Details, and an entity's lists hold its stats only. */
export function statBoxLookup(owners: CodeOwners, box: CodeBox, world?: CodeCardWorld): CodeWorldLookup {
  const entityName = (owner: CodeOwner | null) => (owner?.entity && owners.codeName(owner.entity.name)) || unnamedEntity();
  const boxEntityId = box.owner?.kind === 'entity' ? box.owner.entityId : null;
  const entityOwner = boxEntityId === null ? null : owners.all.find((owner) => owner.entity?.id === boxEntityId) ?? null;
  const boxOwnerName = entityName(entityOwner);

  // An owner runs a Blueprint box unless its Link overrides that box.
  let running: readonly (CodeOwner & { entity: Entity })[] | undefined;
  const runningOwners = () => (running ??= (() => {
    if (box.traitId !== undefined) return world ? blueprintTraitRunners(owners, world, box.traitId) : [];
    const original = owners.statWorld.stats.find((stat) => stat.id === box.self.id);
    if (!original) return [];
    return owners.all.flatMap((owner) => {
      const link = owner.linkOf.get(original.id);
      return owner.entity && link && !overridesScripts(link, original) ? [{ ...owner, entity: owner.entity }] : [];
    });
  })());
  const runningOwnerNames = () => runningOwners().map(entityName);

  let groupMap: ReadonlyMap<string, Stat> | undefined;
  const blueprintGroup = () => (groupMap ??= owners.byCodeName(blueprintGroupStats(owners.statWorld, box.self)));

  const cards = () => (world ? sharedCardIndex(owners, world) : null);

  /** A stat's {@link Named} half among the stats of one list. An Enabled Requirement on the later one lets play decide. */
  const statName = (list: readonly Stat[], winner: Stat, key: string, entityId?: string): Named => sharedName(
    list.filter((stat) => owners.codeName(stat.name) === key),
    winner.enabledWhen?.length ? (stat) => ({ kind: 'stat', statId: stat.id, ...(entityId ? { entityId } : {}) }) : undefined,
  );
  const onEntity = (owner: CodeOwner, key: string): CodeStatRecord | null => {
    const stat = owner.byCodeName.get(key);
    return stat && owner.entity
      ? { stat, owners: [entityName(owner)], entityId: owner.entity.id, ...statName(owner.stats, stat, key, owner.entity.id) }
      : null;
  };
  const entityRecord = (owner: CodeOwner & { entity: Entity }): CodeEntityRecord => ({
    entity: owner.entity,
    stats: [...owner.byCodeName.keys()],
    ...cards()?.entityNames(owner.entity.id) ?? { traits: [], placeholders: [] },
  });

  const ownerEntityIds = (): readonly string[] => {
    if (!box.owner) return [];
    if (box.owner.kind === 'blueprint') return runningOwners().map((owner) => owner.entity.id);
    return [box.owner.entityId];
  };
  /** Each of `entityIds` whose set has a trait `key` names, in that order, with that trait. */
  const ownersWithTrait = (entityIds: readonly string[], key: string): { name: string; record: CodeTraitRecord }[] => {
    const index = cards();
    return index ? entityIds.flatMap((id) => {
      const record = index.entityTrait(id, key);
      return record ? [{ name: index.entityName(id), record }] : [];
    }) : [];
  };
  const traitsOn = (entityIds: readonly string[], key: string) => ownersWithTrait(entityIds, key).map((found) => found.record);
  /** The entities `persona` or `owner` reaches, where there are two or more (T15-1). */
  const severalReached = (route: TraitOwner['route']): readonly string[] | null => {
    const reached = route === 'persona' ? owners.playable.map((target) => target.entity.id) : route === 'owner' ? ownerEntityIds() : [];
    return reached.length > 1 ? reached : null;
  };
  const traits = (owner: TraitOwner, key: string): CodeTraitRecord[] => {
    switch (owner.route) {
      case 'world': {
        const record = cards()?.worldTrait(key);
        return record ? [record] : [];
      }
      case 'owner': return traitsOn(ownerEntityIds(), key);
      case 'entity': {
        const target = owners.byName.get(owner.entity);
        return target ? traitsOn([target.entity.id], key) : [];
      }
      case 'persona': return traitsOn(owners.playable.map((target) => target.entity.id), key);
      case 'unnamed': return [];
    }
  };

  return {
    text(name) {
      const index = cards();
      return world && index ? textReading({
        owners, world, entries: index.entries,
        globalTraitOwners: (key) => [i18n.t(($) => $.game.codeCards.sources.you), ...index.worldTrait(key)?.owners ?? []],
        traitHolders: index.traitHolders,
      }, name) : undefined;
    },
    self() {
      if (!box.owner) return { stat: box.self, scope: 'global', owners: [] };
      if (box.owner.kind === 'blueprint') return { stat: box.self, scope: 'blueprint', owners: runningOwnerNames() };
      return { stat: box.self, owners: [boxOwnerName], entityId: box.owner.entityId };
    },
    owner() {
      if (!box.owner) return { kind: 'empty' };
      if (box.owner.kind === 'blueprint') return { kind: 'blueprint', owners: runningOwnerNames() };
      if (!entityOwner?.entity) return null;
      return { kind: 'entity', entity: entityRecord({ ...entityOwner, entity: entityOwner.entity }) };
    },
    ownerEntityIds,
    stat(owner, key) {
      switch (owner.route) {
        case 'world': {
          const stat = owners.world.byCodeName.get(key);
          return stat ? { stat, scope: 'global', owners: [], ...statName(owners.world.stats, stat, key) } : null;
        }
        case 'owner': {
          if (!box.owner) return null;
          if (box.owner.kind === 'blueprint') {
            const stat = blueprintGroup().get(key);
            return stat ? { stat, scope: 'blueprint', owners: runningOwnerNames(), ...statName(blueprintGroupStats(owners.statWorld, box.self), stat, key) } : null;
          }
          return entityOwner && onEntity(entityOwner, key);
        }
        case 'entity': {
          const target = owners.byName.get(owner.entity);
          return target ? onEntity(target, key) : null;
        }
        case 'persona': {
          // One playable entity is no route over several: its stat reads as `entities[...]` reads it (T15-1).
          if (owners.playable.length === 1) return onEntity(owners.playable[0], key);
          // Values show only where every owner links one Blueprint stat, which then supplies them (Q34).
          const withStat = owners.playable.flatMap((target) => {
            const stat = target.byCodeName.get(key);
            return stat ? [{ owner: target, stat }] : [];
          });
          if (!withStat.length) return null;
          // A linked stat keeps its Blueprint's id, which no own stat shares.
          const id = withStat[0].stat.id;
          const shared = withStat.every((found) => found.stat.id === id);
          return { stat: shared ? owners.statWorld.stats.find((stat) => stat.id === id) ?? null : null, owners: withStat.map((found) => entityName(found.owner)) };
        }
        case 'unnamed': return null;
      }
    },
    trait(owner, key) {
      const reached = severalReached(owner.route);
      if (!reached) return traits(owner, key)[0] ?? null;
      const found = ownersWithTrait(reached, key);
      if (!found.length) return null;
      const names = found.map((each) => each.name);
      const [{ record }] = found;
      // A route over several owners counts no shared names.
      return found.every((each) => each.record.trait.id === record.trait.id) ? { ...record, sameName: undefined, owners: names } : { trait: null, owners: names };
    },
    traits,
    placeholder: (placeholder) => cards()?.placeholder(placeholder) ?? null,
    ownedPlaceholder(reached) {
      const index = cards();
      if (!index || !reached.length) return null;
      const names = reached.map((each) => index.entityName(each.entityId));
      const shared = index.sharedPlaceholder(reached.map((each) => each.placeholder));
      return shared ? index.placeholder(shared, names) : { placeholder: null, owners: names };
    },
    entity(key) {
      const target = owners.byName.get(key);
      if (!target) return null;
      const same = owners.all.flatMap(({ entity }) => (entity && owners.codeName(entity.name) === key ? [entity] : []));
      // Play can leave out the later one, or put an earlier persona first.
      const decided = !!target.entity.enabledWhen?.length || playsOnlyWhenPicked(target.entity) || same.slice(0, -1).some(canBePlayer);
      return { ...entityRecord(target), ...sharedName(same, decided ? (entity) => ({ kind: 'entity', entityId: entity.id }) : undefined) };
    },
    dictionary: (key) => cards()?.dictionary(key) ?? null,
    location: (key, mapKey) => cards()?.location(key, mapKey) ?? null,
    option: (key) => cards()?.option(key) ?? null,
    currency: (key) => cards()?.currency(key) ?? null,
    body: (key) => cards()?.body(key) ?? null,
    equipSlot: (key) => cards()?.equipSlot(key) ?? null,
    effect: (key) => cards()?.effect(key) ?? null,
    item: (key) => cards()?.item(key) ?? null,
    skill: (key) => cards()?.skill(key) ?? null,
    heldSelf: () => (box.held ? cards()?.held(box.held) ?? null : null),
    heldPlaceholder(path) {
      const index = cards();
      if (!index || box.held?.kind !== 'item') return undefined;
      const found = index.itemPlaceholder(box.held.id, path);
      return found ? { record: index.placeholder(found.placeholder), count: found.count } : null;
    },
    persona: () => owners.playable.map(entityName),
    uses: (item) => {
      // Other kinds are read the way their cards are, so they need the world beyond its stats.
      if (!world) return item.kind === 'stat' ? statUses(owners, item) : [];
      const nameOffsets = nameUseOffsets(owners, world, item);
      return item.kind === 'stat' ? statUses(owners, item, world, nameOffsets)
        : itemUses(owners, world, item, (other) => statBoxLookup(owners, other, world), nameOffsets);
    },
  };
}
