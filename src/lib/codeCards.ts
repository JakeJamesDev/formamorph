/**
 * What a hover card says about the name at a position. A pure reading of the code through the one resolver,
 * so the card and the completion list never describe a name two ways. The editor only draws the model.
 */

import type { SyntaxNode } from '@lezer/common';
import { formatList, formatNumber } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { isMethodEntry, type CodeAccess, type SurfaceEntry } from '@/lib/codeSurface';
import { namedEntries } from '@/lib/loreToggles';
import { canBePlayer } from '@/lib/owners';
import type { DocTarget } from '@/lib/docs/docsLinks';
import type {
  CodeBodyRecord, CodeCurrencyRecord, CodeCurrencyStat, CodeDictionaryRecord, CodeEffectRecord, CodeEntityRecord, CodeHeldRecord, CodeItemRecord, CodeItemScope, CodeLocationRecord, CodeOptionRecord, CodeOwnersRecord, CodeOwnerRecord,
  CodePlaceholderOwner, CodePlaceholderRecord, CodeSkillRecord, CodeSlotRecord, CodeSource, CodeStatRecord, CodeTraitRecord, CodeWorldLookup, SameName, SlotCapacity,
} from '@/lib/codeWorldLookup';
import { ITEM_WHEN_LABEL, itemStackable, stateWord, WHEN_EMPTY_LABEL } from '@/lib/items';
import { skillChance, skillWhere } from '@/lib/skills';
import { placeholderKindLabel, placeholderKindNoun, placeholderWeight } from '@/lib/placeholders';
import { regenPer, regenUnitOf } from '@/lib/regenUnits';
import { statMin, statStartValue } from '@/lib/statDescriptorGeometry';
import { OPTIONS_GLOBAL } from '@/lib/statCodeExecutor';
import { isUnknownEntry, memberEntries, placeholderAt, placeholderNameCount, type SurfaceAnalysisOptions } from '@/lib/statCodeAnalysis';
import { isIdentifier } from '@/lib/statCodePaths';
import { parseCode, resolveCodeName, type ArrayElement, type CodeMapOwner, type CodeValue, type PlaceholderOwner, type RecordKind, type ResolvedCodeName } from '@/lib/statCodeResolver';
import { DAYPART_OPTIONS, parseTemplateSlots } from '@/lib/statCodeTemplates';
import { bareTextName, type KindCount, type TextCardKind, type TextReading } from '@/lib/codeTextReading';
import { durationLabel } from '@/lib/timedRowMigration';
import { choiceDefault, optionRange, optionStep, snapNumber } from '@/lib/worldOptions';
import type { CurrencyBacking, Effect, ItemEffectDuration, Placeholder, RegenUnit, SkillTargetKind, Stat, TraitMode, ValuedWorldOption } from '@/types';

/** What a name the code declares is, as the author wrote it. */
export type DeclarationKind = 'const' | 'let' | 'var' | 'function' | 'class' | 'parameter';

/** What a card names: a sandbox global, a member of one, an entry of one of the world's maps, a name the
 *  code declares, or a template slot. */
export type CodeCardKind =
  | 'global' | 'property' | 'method' | 'stat' | 'trait' | 'placeholder' | 'entity' | 'dictionary' | 'entry' | 'location'
  | 'worldOption' | 'currency' | 'effect' | 'item' | 'skill' | 'body' | 'equipSlot'
  | DeclarationKind | 'slot';

/** The card's first line: what the name is, the path it reads as, and its type. A declared name has no type. */
export interface CodeCardSignature {
  kind: CodeCardKind;
  /** Set where the name fits an entry of each of two kinds, which the card then names both. */
  kinds?: readonly CodeCardKind[];
  /** Where an item no entity owns lives, named beside its kind (Q8). */
  scope?: CodeItemScope;
  path: string;
  type?: string;
}

/** A card kind as the card names it. A declaration keyword stays as the code writes it. */
function kindLabel(kind: CodeCardKind): string {
  switch (kind) {
    case 'global': return i18n.t(($) => $.game.codeCards.kinds.global);
    case 'property': return i18n.t(($) => $.game.codeCards.kinds.property);
    case 'method': return i18n.t(($) => $.game.codeCards.kinds.method);
    case 'stat': return i18n.t(($) => $.game.codeCards.kinds.stat);
    case 'trait': return i18n.t(($) => $.game.codeCards.kinds.trait);
    case 'placeholder': return i18n.t(($) => $.game.codeCards.kinds.placeholder);
    case 'entity': return i18n.t(($) => $.game.codeCards.kinds.entity);
    case 'dictionary': return i18n.t(($) => $.game.codeCards.kinds.dictionary);
    case 'entry': return i18n.t(($) => $.game.codeCards.kinds.entry);
    case 'location': return i18n.t(($) => $.game.codeCards.kinds.location);
    case 'worldOption': return i18n.t(($) => $.game.codeCards.kinds.worldOption);
    case 'currency': return i18n.t(($) => $.game.codeCards.kinds.currency);
    case 'effect': return i18n.t(($) => $.game.codeCards.kinds.effect);
    case 'item': return i18n.t(($) => $.game.codeCards.kinds.item);
    case 'skill': return i18n.t(($) => $.game.codeCards.kinds.skill);
    case 'body': return i18n.t(($) => $.game.codeCards.kinds.body);
    case 'equipSlot': return i18n.t(($) => $.game.codeCards.kinds.equipSlot);
    case 'parameter': return i18n.t(($) => $.game.codeCards.kinds.parameter);
    case 'slot': return i18n.t(($) => $.game.codeCards.kinds.slot);
    case 'const': case 'let': case 'var': case 'function': case 'class': return kind;
  }
}

/** A stat, trait or placeholder named with where it lives. */
function scopedLabel(kind: 'stat' | 'trait' | 'placeholder', scope: CodeItemScope): string {
  switch (`${scope}:${kind}` as const) {
    case 'global:stat': return i18n.t(($) => $.game.codeCards.scoped.global.stat);
    case 'global:trait': return i18n.t(($) => $.game.codeCards.scoped.global.trait);
    case 'global:placeholder': return i18n.t(($) => $.game.codeCards.scoped.global.placeholder);
    case 'world:stat': return i18n.t(($) => $.game.codeCards.scoped.world.stat);
    case 'world:trait': return i18n.t(($) => $.game.codeCards.scoped.world.trait);
    case 'world:placeholder': return i18n.t(($) => $.game.codeCards.scoped.world.placeholder);
    case 'blueprint:stat': return i18n.t(($) => $.game.codeCards.scoped.blueprint.stat);
    case 'blueprint:trait': return i18n.t(($) => $.game.codeCards.scoped.blueprint.trait);
    case 'blueprint:placeholder': return i18n.t(($) => $.game.codeCards.scoped.blueprint.placeholder);
  }
}

/** What the name is, as the card's first line says it: "stat", or "global stat" and "Blueprint stat". Only a
 *  stat, trait or placeholder carries a scope. */
export const scopedKind = ({ kind, kinds, scope }: Pick<CodeCardSignature, 'kind' | 'kinds' | 'scope'>): string =>
  kinds ? formatList(kinds.map(kindLabel), 'disjunction') : (scope && (kind === 'stat' || kind === 'trait' || kind === 'placeholder') ? scopedLabel(kind, scope) : kindLabel(kind));

/** One World Details row. */
export interface CodeCardRow {
  label: string;
  value: string;
}

/** The world item a card names, for links that open or search it. */
export type CodeCardItem =
  | { kind: 'stat'; statId: string; entityId?: string }
  | { kind: 'trait'; traitId: string; entityId?: string }
  | { kind: 'placeholder'; placeholderId: string }
  | { kind: 'entity'; entityId: string }
  | { kind: 'dictionary'; dictionaryId: string }
  | { kind: 'location'; locationId: string }
  | { kind: 'worldOption'; optionId: string }
  | { kind: 'currency'; currencyId: string }
  | { kind: 'effect'; effectId: string }
  | { kind: 'item'; itemId: string }
  | { kind: 'skill'; skillId: string }
  | { kind: 'body'; bodyId: string }
  | { kind: 'equipSlot'; slotId: string };

/** One Allowed Values line. A weight of 0 never draws, so the card fades it. */
export interface CodeCardValue {
  text: string;
  /** Absent where values carry no weight, as clock dayparts don't. */
  weight?: number;
}

/** What a name can hold, cut to {@link CARD_LIST_CAP} values. */
export interface CodeCardValues {
  values: readonly CodeCardValue[];
  /** How many values the cut left out. */
  more: number;
}

/** An action a card offers. */
export type CodeCardLink =
  /** Move the caret to the declaration at `at`, on `line` (from 1). */
  | { id: 'goToLine'; at: number; line: number }
  /** Read the global's section of the Guide. */
  | { id: 'guide'; target: DocTarget };

export interface CodeCard {
  /** The span of code the card describes. */
  from: number;
  to: number;
  signature: CodeCardSignature;
  /** Absent where the name is no field a write could reach. */
  access?: CodeAccess;
  description?: string;
  /** The record a `self` card describes, under the general line. */
  recordDescription?: string;
  allowedValues?: CodeCardValues;
  /** World Details, from the box's lookup. */
  rows?: CodeCardRow[];
  item?: CodeCardItem;
  /** Set in place of `item` where only play can decide the entry: each entry the name can read. */
  playDecides?: readonly CodeCardItem[];
  /** What a slot starts as. Absent where the template declares none. */
  defaultValue?: string;
  links?: CodeCardLink[];
}

/** `base` and one key, by dot where the key allows it. */
const keyPath = (base: string, key: string) => (isIdentifier(key) ? `${base}.${key}` : `${base}[${JSON.stringify(key)}]`);

/** The path to an owner's own maps, with its trailing dot. Empty for the world's maps. */
function ownerPrefix(owner: CodeMapOwner): string {
  /* eslint-disable i18next/no-literal-string -- script paths */
  switch (owner.route) {
    case 'world': return '';
    case 'owner': return 'owner.';
    case 'persona': return 'persona.';
    case 'entity': return `${keyPath('entities', owner.entity)}.`;
    case 'dictionary': return `${keyPath('dictionaries', owner.dictionary)}.`;
    case 'item': return `${keyPath('items', owner.item)}.`;
    case 'self': return 'self.';
    // No path names it, so the card shows the map alone.
    case 'unnamed': return '';
  }
  /* eslint-enable i18next/no-literal-string */
}

/** The type an element of each array shape has. */
// eslint-disable-next-line no-restricted-syntax -- script type names
const ELEMENT_ROOT: Record<ArrayElement, string> = { memory: 'Memory', entity: 'Entity', exit: 'Exit', genericInstance: 'GenericEntityInstance' };

/** The script type of an equipment name. */
const equipmentRoot = { body: { type: 'Body' }, equipSlot: { type: 'Slot' } } as const;

/** The type an entry of each record map has. */
// eslint-disable-next-line no-restricted-syntax -- script type names
const RECORD_ROOT: Record<RecordKind, string> = { item: 'Item', currency: 'Currency', effect: 'Effect', skill: 'Skill' };

/** What a member's path starts with: the type an entry of a map has, or the exact path of a one-off object. */
function memberRootName(value: CodeValue): string {
  /* eslint-disable i18next/no-literal-string -- script type names and paths */
  switch (value.is) {
    case 'stat': return 'Stat';
    case 'statPrevious': return 'Stat.previous';
    case 'statDelta': return 'Stat.delta';
    case 'deltaSource': return `Stat.delta.${value.source}`;
    case 'trait': return 'Trait';
    case 'placeholders': return 'Placeholder';
    case 'entity': case 'owner': return 'Entity';
    case 'dictionary': return 'Dictionary';
    case 'dictionaryEntry': return 'DictionaryEntry';
    case 'locationEntry': return 'Location';
    case 'persona': return 'persona';
    case 'record': return RECORD_ROOT[value.of];
    case 'clock': case 'listed': return value.path;
    case 'array': return value.path ?? 'Array';
    case 'element': return ELEMENT_ROOT[value.of];
    default: return value.is;
  }
  /* eslint-enable i18next/no-literal-string */
}

function statTypeLabel(type: Stat['type']): string {
  switch (type) {
    case 'number': return i18n.t(($) => $.game.codeCards.statTypes.number);
    case 'percentage': return i18n.t(($) => $.game.codeCards.statTypes.percentage);
  }
}

/** A Regen amount per story unit. */
function regenPerStory(amount: string, unit: RegenUnit): string {
  switch (unit) {
    case 'minutes': return i18n.t(($) => $.game.codeCards.regenPerStory.minutes, { amount });
    case 'hours': return i18n.t(($) => $.game.codeCards.regenPerStory.hours, { amount });
    case 'days': return i18n.t(($) => $.game.codeCards.regenPerStory.days, { amount });
    case 'weeks': return i18n.t(($) => $.game.codeCards.regenPerStory.weeks, { amount });
  }
}

/** A stat amount in the stat's own units. */
const amount = (stat: Stat, n: number) => `${formatNumber(n)}${stat.type === 'percentage' ? '%' : ''}`;
const signed = (stat: Stat, n: number) => (n < 0 ? `−${amount(stat, -n)}` : `+${amount(stat, n)}`);

/** The tag and the Owners value where no one owns an item. */
export const noOwnersLabel = (): string => i18n.t(($) => $.game.codeCards.noOwners);

/** An owner list as one value, cut at the cap. */
const ownersText = (owners: readonly string[]) => listText(owners, noOwnersLabel());

type StatRecord = CodeStatRecord & { stat: Stat };

/**
 * A stat card's value rows, in order, with Owners among them. A row is left out where its `drops` holds: a field
 * at its default (Q27, Q35), or Owners on a global stat (Q8). Type and Range always show.
 */
const STAT_ROWS: readonly {
  label: string;
  value: (record: StatRecord) => string;
  drops?: (record: StatRecord) => boolean;
}[] = [
  { get label() { return i18n.t(($) => $.game.codeCards.rows.type); }, value: ({ stat }) => statTypeLabel(stat.type) ?? stat.type },
  { get label() { return i18n.t(($) => $.game.codeCards.rows.range); }, value: ({ stat }) => `${formatNumber(stat.min)} – ${amount(stat, stat.max)}` },
  {
    get label() { return i18n.t(($) => $.game.codeCards.rows.startsAt); },
    value: ({ stat }) => amount(stat, statStartValue(stat)),
    drops: ({ stat }) => statStartValue(stat) === statMin(stat),
  },
  {
    get label() { return i18n.t(($) => $.game.codeCards.rows.regen); },
    value: ({ stat }) => {
      const unit = regenUnitOf(stat);
      return regenPerStory(signed(stat, regenPer(stat.regen, unit)), unit);
    },
    drops: ({ stat }) => !stat.regen,
  },
  { get label() { return i18n.t(($) => $.game.codeCards.rows.owners); }, value: ({ owners }) => ownersText(owners), drops: ({ scope }) => scope === 'global' },
  {
    get label() { return i18n.t(($) => $.game.codeCards.rows.shownTo); },
    value: ({ stat }) => (stat.hidden ? i18n.t(($) => $.game.codeCards.aiOnly) : i18n.t(($) => $.game.codeCards.aiAndPlayer)),
    drops: ({ stat }) => !stat.hidden,
  },
];

/** The most names or values a card lists before "and N more". */
export const CARD_LIST_CAP = 12;

/** `names` as a comma list, cut at the cap. */
export function listText(names: readonly string[], empty?: string): string {
  if (!names.length) return empty ?? i18n.t(($) => $.game.codeCards.none);
  const shown = formatList(names.slice(0, CARD_LIST_CAP), 'unit');
  return names.length > CARD_LIST_CAP ? i18n.t(($) => $.game.codeCards.listMore, { shown, count: names.length - CARD_LIST_CAP }) : shown;
}

const ownersRow = (owners: readonly string[]): CodeCardRow => ({ label: i18n.t(($) => $.game.codeCards.rows.owners), value: ownersText(owners) });

/** A stat's World Details. Only the Owners row where the lookup has no single stat to show (Q34). */
export function statRows(record: CodeStatRecord): CodeCardRow[] {
  const { stat } = record;
  if (!stat) return [ownersRow(record.owners)];
  const full = { ...record, stat };
  return STAT_ROWS.filter((row) => !row.drops?.(full)).map((row) => ({ label: row.label, value: row.value(full) }));
}

type CountedKind = 'stat' | 'trait' | 'placeholder' | 'entity' | 'dictionary' | 'entry' | 'location' | 'worldOption' | 'currency' | 'effect' | 'item' | 'skill' | 'body' | 'equipSlot';

function sameNameValue(kind: CountedKind, count: number): string {
  switch (kind) {
    case 'stat': return i18n.t(($) => $.game.codeCards.sameName.stat, { count });
    case 'trait': return i18n.t(($) => $.game.codeCards.sameName.trait, { count });
    case 'placeholder': return i18n.t(($) => $.game.codeCards.sameName.placeholder, { count });
    case 'entity': return i18n.t(($) => $.game.codeCards.sameName.entity, { count });
    case 'dictionary': return i18n.t(($) => $.game.codeCards.sameName.dictionary, { count });
    case 'entry': return i18n.t(($) => $.game.codeCards.sameName.entry, { count });
    case 'location': return i18n.t(($) => $.game.codeCards.sameName.location, { count });
    case 'worldOption': return i18n.t(($) => $.game.codeCards.sameName.worldOption, { count });
    case 'currency': return i18n.t(($) => $.game.codeCards.sameName.currency, { count });
    case 'effect': return i18n.t(($) => $.game.codeCards.sameName.effect, { count });
    case 'item': return i18n.t(($) => $.game.codeCards.sameName.item, { count });
    case 'skill': return i18n.t(($) => $.game.codeCards.sameName.skill, { count });
    case 'body': return i18n.t(($) => $.game.codeCards.sameName.body, { count });
    case 'equipSlot': return i18n.t(($) => $.game.codeCards.sameName.equipSlot, { count });
  }
}

const sameNameRow = (kind: CountedKind, count: number): CodeCardRow =>
  ({ label: i18n.t(($) => $.game.codeCards.rows.sameName), value: sameNameValue(kind, count) });

/** `card` with its record's details, then the Same Name row. Where play decides the entry, the row only. */
function keyCard(
  card: CodeCard, kind: CountedKind, shared: SameName | undefined, details: () => Partial<CodeCard>, scope?: CodeItemScope,
): CodeCard {
  if (shared?.playDecides) return { ...withScope(card, scope), rows: [sameNameRow(kind, shared.count)], playDecides: shared.playDecides };
  const full = { ...withScope(card, scope), ...details() };
  return shared ? { ...full, rows: [...full.rows ?? [], sameNameRow(kind, shared.count)] } : full;
}

const statItem = ({ stat, entityId }: CodeStatRecord): CodeCardItem | undefined =>
  (stat ? { kind: 'stat', statId: stat.id, ...(entityId ? { entityId } : {}) } : undefined);

/** A stat card's world half: the authored description, the rows and the item. */
function statDetails(record: CodeStatRecord): Pick<CodeCard, 'description' | 'rows' | 'item'> {
  const item = statItem(record);
  return {
    ...(record.stat?.description ? { description: record.stat.description } : {}),
    rows: statRows(record),
    ...(item ? { item } : {}),
  };
}

function traitModeLabel(mode: TraitMode | 'optional'): string {
  switch (mode) {
    case 'optional': return i18n.t(($) => $.game.codeCards.traitModes.optional);
    case 'alwaysOn': return i18n.t(($) => $.game.codeCards.traitModes.alwaysOn);
    case 'hidden': return i18n.t(($) => $.game.codeCards.traitModes.hidden);
  }
}

/** One Requirement's line: a Requirement after the first holds instead of the ones above it. */
const requirementLine = (clauses: readonly string[], first: boolean): string => {
  const joined = formatList(clauses, 'conjunction');
  return first ? joined : i18n.t(($) => $.game.codeCards.requiresOr, { clauses: joined });
};

/** One line per Requirement. */
const requiresRows = (requires: readonly (readonly string[])[]): CodeCardRow[] => (requires.length
  ? [{ label: i18n.t(($) => $.game.codeCards.rows.requires), value: requires.map((requirement, i) => requirementLine(requirement, i === 0)).join('\n') }]
  : []);

/** A trait's World Details: Mode, then Requires and Changes where set, then the owners. Only the owners where they differ (Q37). */
export function traitRows(record: CodeTraitRecord | CodeOwnersRecord): CodeCardRow[] {
  if (!record.trait) return [ownersRow(record.owners)];
  const { trait, requires, changes, owners, scope } = record;
  return [
    { label: i18n.t(($) => $.game.codeCards.rows.mode), value: traitModeLabel(trait.mode ?? 'optional') },
    ...requiresRows(requires),
    ...(changes.length ? [{ label: i18n.t(($) => $.game.codeCards.rows.changes), value: listText(changes) }] : []),
    // A global trait has no owner to list (Q8).
    ...(scope === 'global' ? [] : [ownersRow(owners)]),
  ];
}

function traitDetails(record: CodeTraitRecord | CodeOwnersRecord): Pick<CodeCard, 'description' | 'rows' | 'item'> {
  if (!record.trait) return { rows: traitRows(record) };
  const { trait, entityId } = record;
  const description = trait.playerDescription || trait.aiDescription;
  return {
    ...(description ? { description } : {}),
    rows: traitRows(record),
    item: { kind: 'trait', traitId: trait.id, ...(entityId ? { entityId } : {}) },
  };
}

/** Each value with its weight, weights a Copy changes included. */
export function placeholderValues(placeholder: Placeholder): CodeCardValues {
  const values = placeholder.values.map((value) => ({ text: value.text, weight: placeholderWeight(placeholder, value) }));
  return cappedValues(values);
}

const cappedValues = (values: CodeCardValues['values']): CodeCardValues =>
  ({ values: values.slice(0, CARD_LIST_CAP), more: Math.max(0, values.length - CARD_LIST_CAP) });

function placeholderDetails(record: CodePlaceholderRecord | CodeOwnersRecord): Pick<CodeCard, 'rows' | 'item' | 'allowedValues'> {
  if (!record.placeholder) return { rows: [ownersRow(record.owners)] };
  const { placeholder, parent, pins, owners } = record;
  return {
    rows: [
      ...(owners.length ? [ownersRow(owners)] : []),
      ...(parent ? [{ label: i18n.t(($) => $.game.codeCards.rows.parentPlaceholder), value: parent }] : []),
      { label: i18n.t(($) => $.game.codeCards.rows.kind), value: placeholderKindLabel(placeholderKindNoun(placeholder)) },
      ...(pins.length ? [{ label: i18n.t(($) => $.game.codeCards.rows.pinnedBy), value: pins.join('\n') }] : []),
    ],
    item: { kind: 'placeholder', placeholderId: placeholder.id },
    allowedValues: placeholderValues(placeholder),
  };
}

/** Each entity `persona` or `owner` reaches, with options that read it as the only one. */
function reachedEntities(owner: PlaceholderOwner, options: SurfaceAnalysisOptions): [string, SurfaceAnalysisOptions][] {
  const { lookup } = options;
  if (owner.route === 'owner' && lookup) {
    return lookup.ownerEntityIds().map((id) => [id, { ...options, lookup: { ...lookup, ownerEntityIds: () => [id] } }]);
  }
  if (owner.route !== 'persona') return [];
  return (options.entities ?? []).filter((entity) => entity.persona).map((entity) => [entity.id, { ...options, entities: [entity] }]);
}

/** Each entity a `persona` or `owner` placeholder route reaches that owns the placeholder, with it. */
export function reachedPlaceholderOwners(
  owner: PlaceholderOwner, path: readonly string[], options: SurfaceAnalysisOptions,
  reached = reachedEntities(owner, options),
): CodePlaceholderOwner[] {
  return reached.flatMap(([entityId, each]) => {
    const placeholder = placeholderAt(owner, path, each);
    return placeholder ? [{ entityId, placeholder }] : [];
  });
}

/** An entity's World Details: what it is, then the names its maps hold. */
export function entityRows({ entity, stats, traits, placeholders }: CodeEntityRecord): CodeCardRow[] {
  return [
    ...(entity.type ? [{ label: i18n.t(($) => $.game.codeCards.rows.type), value: entity.type }] : []),
    ...(canBePlayer(entity) ? [{ label: i18n.t(($) => $.game.codeCards.rows.persona), value: i18n.t(($) => $.game.codeCards.playable) }] : []),
    { label: i18n.t(($) => $.game.codeCards.rows.stats), value: listText(stats) },
    { label: i18n.t(($) => $.game.codeCards.rows.traits), value: listText(traits) },
    { label: i18n.t(($) => $.game.codeCards.rows.placeholders), value: listText(placeholders) },
  ];
}

function entityDetails(record: CodeEntityRecord): Pick<CodeCard, 'description' | 'rows' | 'item'> {
  const description = record.entity.playerDescription;
  return { ...(description ? { description } : {}), rows: entityRows(record), item: { kind: 'entity', entityId: record.entity.id } };
}

function dictionaryDetails({ dictionary, placeholders }: CodeDictionaryRecord): Pick<CodeCard, 'description' | 'rows' | 'item'> {
  return {
    ...(dictionary.description ? { description: dictionary.description } : {}),
    rows: [
      { label: i18n.t(($) => $.game.codeCards.rows.placeholders), value: listText(placeholders) },
      { label: i18n.t(($) => $.game.codeCards.rows.entries), value: formatNumber(dictionary.entries.length) },
    ],
    item: { kind: 'dictionary', dictionaryId: dictionary.id },
  };
}

function locationDetails({ location, present }: CodeLocationRecord): Pick<CodeCard, 'description' | 'rows' | 'item'> {
  const description = location.playerDescription;
  return {
    ...(description ? { description } : {}),
    rows: [
      ...(location.isStarting ? [{ label: i18n.t(($) => $.game.codeCards.rows.starting), value: i18n.t(($) => $.game.codeCards.yes) }] : []),
      { label: i18n.t(($) => $.game.codeCards.rows.present), value: listText(present) },
    ],
    item: { kind: 'location', locationId: location.id },
  };
}

function optionTypeLabel(type: ValuedWorldOption['type']): string {
  switch (type) {
    case 'choice': return i18n.t(($) => $.game.codeCards.optionTypes.choice);
    case 'boolean': return i18n.t(($) => $.game.codeCards.optionTypes.boolean);
    case 'number': return i18n.t(($) => $.game.codeCards.optionTypes.number);
  }
}

/** The type a script reads an Option as. */
function optionValueType(type: ValuedWorldOption['type']): string {
  /* eslint-disable i18next/no-literal-string -- script type names */
  switch (type) {
    case 'choice': return 'string';
    case 'boolean': return 'boolean';
    case 'number': return 'number';
  }
  /* eslint-enable i18next/no-literal-string */
}

/** What a script reads in a new game, as the card writes it. Absent for a choice with no values. */
function optionDefaultText(option: ValuedWorldOption): string | undefined {
  switch (option.type) {
    case 'choice': {
      const id = choiceDefault(option.values, option.default);
      return option.values.find((value) => value.id === id)?.name;
    }
    case 'boolean': return String(option.default);
    case 'number': return formatNumber(snapNumber(option, option.default));
  }
}

/** Each value a script can read, or undefined for a number, whose Range row says it. */
function optionValues(option: ValuedWorldOption): CodeCardValues | undefined {
  if (option.type === 'number') return undefined;
  const texts = option.type === 'boolean' ? [String(true), String(false)] : option.values.map((value) => value.name);
  if (!texts.length) return undefined;
  return cappedValues(texts.map((text) => ({ text })));
}

function optionRows(option: ValuedWorldOption): CodeCardRow[] {
  const fallback = optionDefaultText(option);
  const no = i18n.t(($) => $.game.codeCards.no);
  const rows: CodeCardRow[] = [{ label: i18n.t(($) => $.game.codeCards.rows.type), value: optionTypeLabel(option.type) }];
  if (fallback !== undefined) rows.push({ label: i18n.t(($) => $.game.codeCards.rows.default), value: fallback });
  if (option.type === 'number') {
    const { lo, hi } = optionRange(option);
    rows.push({ label: i18n.t(($) => $.game.codeCards.rows.range), value: `${formatNumber(lo)} – ${formatNumber(hi)}` });
    if (optionStep(option) !== 1) rows.push({ label: i18n.t(($) => $.game.codeCards.rows.step), value: formatNumber(optionStep(option)) });
  }
  if (!option.shownToPlayer) rows.push({ label: i18n.t(($) => $.game.codeCards.rows.shownToPlayer), value: no });
  if (!option.midGame) rows.push({ label: i18n.t(($) => $.game.codeCards.rows.changeableDuringPlay), value: no });
  return rows;
}

function optionDetails({ option }: CodeOptionRecord): Pick<CodeCard, 'description' | 'rows' | 'item' | 'allowedValues'> {
  const values = optionValues(option);
  return {
    ...(option.playerDescription ? { description: option.playerDescription } : {}),
    rows: optionRows(option),
    ...(values ? { allowedValues: values } : {}),
    item: { kind: 'worldOption', optionId: option.id },
  };
}

function currencyTypeLabel(kind: CurrencyBacking['kind']): string {
  switch (kind) {
    case 'stat': return i18n.t(($) => $.game.codeCards.currencyTypes.stat);
    case 'items': return i18n.t(($) => $.game.codeCards.currencyTypes.items);
    case 'name': return i18n.t(($) => $.game.codeCards.currencyTypes.name);
  }
}

/** "Grit (Tom)" for an owned stat, "Grit (Blueprint stat)" for a Blueprint one, else its name. */
function currencyStatText(stat: CodeCurrencyStat): string {
  if ('scope' in stat && stat.scope === 'global') return stat.name;
  const kind = 'owner' in stat ? stat.owner : scopedKind({ kind: 'stat', scope: stat.scope });
  return i18n.t(($) => $.game.codeCards.statScoped, { name: stat.name, kind });
}

function currencyDetails({ currency, isDefault, stat, items }: CodeCurrencyRecord): Pick<CodeCard, 'rows' | 'item'> {
  const rows: CodeCardRow[] = [{ label: i18n.t(($) => $.game.codeCards.rows.type), value: currencyTypeLabel(currency.backing.kind) }];
  if (stat) rows.push({ label: i18n.t(($) => $.game.codeCards.rows.stat), value: currencyStatText(stat) });
  if (items.length) {
    rows.push({ label: i18n.t(($) => $.game.codeCards.rows.items), value: listText(items.map(({ name, worth }) => `${name}: ${formatNumber(worth)}`)) });
  }
  if (isDefault) rows.push({ label: i18n.t(($) => $.game.codeCards.rows.default), value: i18n.t(($) => $.game.codeCards.yes) });
  return { rows, item: { kind: 'currency', currencyId: currency.id } };
}

/** A name with its capacity, which 1 leaves out. */
const capacityText = ({ name, capacity }: SlotCapacity): string =>
  (capacity === 1 ? name : i18n.t(($) => $.game.codeCards.slotCapacity, { name, capacity }));

const noneText = (): string => i18n.t(($) => $.game.codeCards.none);

function bodyDetails({ body, isDefault, slots }: CodeBodyRecord): Pick<CodeCard, 'rows' | 'item'> {
  const rows: CodeCardRow[] = [{ label: i18n.t(($) => $.game.codeCards.rows.slots), value: listText(slots.map(capacityText), noneText()) }];
  if (isDefault) rows.push({ label: i18n.t(($) => $.game.codeCards.rows.default), value: i18n.t(($) => $.game.codeCards.yes) });
  return { rows, item: { kind: 'body', bodyId: body.id } };
}

function slotDetails({ slot, bodies, items }: CodeSlotRecord): Pick<CodeCard, 'rows' | 'item'> {
  return {
    rows: [
      { label: i18n.t(($) => $.game.codeCards.rows.bodies), value: listText(bodies.map(capacityText), noneText()) },
      { label: i18n.t(($) => $.game.codeCards.rows.itemsThatFit), value: listText(items, noneText()) },
    ],
    item: { kind: 'equipSlot', slotId: slot.id },
  };
}

function effectDurationText(duration: ItemEffectDuration): string {
  switch (duration.kind) {
    case 'time': return durationLabel(duration.hours);
    case 'instant': return i18n.t(($) => $.game.codeCards.durations.instant);
    case 'permanent': return i18n.t(($) => $.game.modifiers.untilRemoved);
  }
}

/** Undefined at Refresh, which is the default. */
function stackText({ stackMode, maxCopies }: Effect): string | undefined {
  switch (stackMode) {
    case 'extend': return i18n.t(($) => $.game.codeCards.stackModes.extend);
    case 'stack': return maxCopies === undefined ? i18n.t(($) => $.game.codeCards.stackModes.stack)
      : i18n.t(($) => $.game.codeCards.stackModes.stackUpTo, { count: maxCopies });
    default: return undefined;
  }
}

function sourceName({ kind, name, owner, deleted }: CodeSource): string {
  if (deleted) return i18n.t(($) => $.game.codeCards.sources.deletedTraitOf, { owner });
  switch (kind) {
    case 'you': return i18n.t(($) => $.game.codeCards.sources.you);
    case 'entity': return i18n.t(($) => $.game.codeCards.sources.entity, { name });
    case 'location': return i18n.t(($) => $.game.codeCards.sources.location, { name });
    case 'effect': return i18n.t(($) => $.game.codeCards.sources.effect, { name });
    case 'item': return i18n.t(($) => $.game.codeCards.sources.item, { name });
    case 'skill': return i18n.t(($) => $.game.codeCards.sources.skill, { name });
    case 'trait': return owner === undefined ? i18n.t(($) => $.game.codeCards.sources.trait, { name })
      : i18n.t(($) => $.game.codeCards.sources.traitOf, { name, owner });
  }
}

function sourceText(source: CodeSource): string {
  const holder = sourceName(source);
  const { option } = source;
  return option ? i18n.t(($) => $.game.codeCards.sources.withOption, { holder, name: option.name, value: option.value }) : holder;
}

const comesFromRows = (sources: readonly CodeSource[]): CodeCardRow[] => (sources.length
  ? [{ label: i18n.t(($) => $.game.codeCards.rows.comesFrom), value: listText(sources.map(sourceText)) }]
  : []);

/** `lines` one below the other, cut at the cap. Each can hold a comma of its own. */
function linesText(lines: readonly string[]): string {
  const shown = lines.slice(0, CARD_LIST_CAP).join('\n');
  return lines.length > CARD_LIST_CAP ? i18n.t(($) => $.game.codeCards.listMore, { shown, count: lines.length - CARD_LIST_CAP }) : shown;
}

function slotsText(record: CodeItemRecord): string {
  const [first, ...rest] = record.slots;
  if (!rest.length) return first;
  const names = listText(record.slots);
  return record.item.slotRule?.mode === 'all'
    ? i18n.t(($) => $.game.codeCards.slotModes.all, { names })
    : i18n.t(($) => $.game.codeCards.slotModes.either, { names });
}

function whenEmptyText({ kind, item, state }: NonNullable<CodeItemRecord['whenEmpty']>): string {
  switch (kind) {
    case 'stays': case 'gone': return WHEN_EMPTY_LABEL[kind];
    case 'becomes': return item ? i18n.t(($) => $.game.codeCards.whenEmpty.becomes, { name: item }) : WHEN_EMPTY_LABEL[kind];
    case 'changesState': return state ? i18n.t(($) => $.game.codeCards.whenEmpty.changesState, { state }) : WHEN_EMPTY_LABEL[kind];
  }
}

function itemRows(record: CodeItemRecord): CodeCardRow[] {
  const { item, value, slots, whenEmpty, requires, changes, sources } = record;
  const yes = i18n.t(($) => $.game.codeCards.yes);
  const state = stateWord(item.state);
  const changeLines = changes.map(({ when, text }) => i18n.t(($) => $.game.codeCards.timedChange, { when: ITEM_WHEN_LABEL[when], change: text }));
  return [
    ...(value !== undefined ? [{ label: i18n.t(($) => $.game.codeCards.rows.value), value }] : []),
    ...(slots.length ? [{ label: i18n.t(($) => $.game.codeCards.rows.slots), value: slotsText(record) }] : []),
    ...(item.uses !== undefined ? [{ label: i18n.t(($) => $.game.codeCards.rows.uses), value: formatNumber(item.uses) }] : []),
    ...(whenEmpty ? [{ label: i18n.t(($) => $.game.codeCards.rows.whenEmpty), value: whenEmptyText(whenEmpty) }] : []),
    ...(state ? [{ label: i18n.t(($) => $.game.codeCards.rows.state), value: state }] : []),
    ...(itemStackable(item) ? [] : [{ label: i18n.t(($) => $.game.codeCards.rows.stackable), value: i18n.t(($) => $.game.codeCards.no) }]),
    ...(item.bound ? [{ label: i18n.t(($) => $.game.codeCards.rows.bound), value: yes }] : []),
    ...requiresRows(requires),
    ...(changeLines.length ? [{ label: i18n.t(($) => $.game.codeCards.rows.changes), value: linesText(changeLines) }] : []),
    ...comesFromRows(sources),
  ];
}

const itemDetails = (record: CodeItemRecord): Pick<CodeCard, 'description' | 'rows' | 'item'> => ({
  ...(record.item.playerDescription ? { description: record.item.playerDescription } : {}),
  rows: itemRows(record),
  item: { kind: 'item', itemId: record.item.id },
});

function skillTargetLabel(target: SkillTargetKind): string {
  switch (target) {
    case 'self': return i18n.t(($) => $.game.codeCards.skillTargets.self);
    case 'one': return i18n.t(($) => $.game.codeCards.skillTargets.one);
    case 'allies': return i18n.t(($) => $.game.codeCards.skillTargets.allies);
    case 'enemies': return i18n.t(($) => $.game.codeCards.skillTargets.enemies);
    case 'everyone': return i18n.t(($) => $.game.codeCards.skillTargets.everyone);
  }
}

function skillRows({ skill, cost, requires, results, sources }: CodeSkillRecord): CodeCardRow[] {
  const where = skillWhere(skill);
  const chance = skillChance(skill);
  return [
    { label: i18n.t(($) => $.game.codeCards.rows.target), value: skillTargetLabel(skill.target) },
    ...(cost ? [{ label: i18n.t(($) => $.game.codeCards.rows.cost), value: `${formatNumber(cost.amount)} ${cost.stat}` }] : []),
    ...(skill.cooldown !== undefined ? [{ label: i18n.t(($) => $.game.codeCards.rows.cooldown), value: durationLabel(skill.cooldown) }] : []),
    ...(where === 'both' ? [] : [{
      label: i18n.t(($) => $.game.codeCards.rows.where),
      value: where === 'combat' ? i18n.t(($) => $.game.codeCards.skillWheres.combat) : i18n.t(($) => $.game.codeCards.skillWheres.outOfCombat),
    }]),
    ...(chance < 100 ? [{ label: i18n.t(($) => $.game.codeCards.rows.successChance), value: `${formatNumber(chance)}%` }] : []),
    ...requiresRows(requires),
    ...(results.length ? [{ label: i18n.t(($) => $.game.codeCards.rows.results), value: linesText(results) }] : []),
    ...comesFromRows(sources),
  ];
}

function skillDetails({ skill, ...record }: CodeSkillRecord): Pick<CodeCard, 'description' | 'rows' | 'item'> {
  const description = skill.description || skill.aiDescription;
  return {
    ...(description ? { description } : {}),
    rows: skillRows({ skill, ...record }),
    item: { kind: 'skill', skillId: skill.id },
  };
}

/** A held script's record, as its `self` card shows it. */
function heldDetails(held: CodeHeldRecord): Pick<CodeCard, 'description' | 'rows' | 'item'> {
  switch (held.kind) {
    case 'item': return itemDetails(held.record);
    case 'effect': return effectDetails(held.record);
    case 'skill': return skillDetails(held.record);
  }
}

function effectRows({ effect, changes, sources }: CodeEffectRecord): CodeCardRow[] {
  const yes = i18n.t(($) => $.game.codeCards.yes);
  const stack = stackText(effect);
  return [
    { label: i18n.t(($) => $.game.codeCards.rows.duration), value: effectDurationText(effect.duration) },
    ...(stack ? [{ label: i18n.t(($) => $.game.codeCards.rows.whenAppliedAgain), value: stack }] : []),
    ...(effect.perSource ? [{ label: i18n.t(($) => $.game.codeCards.rows.separateBySource), value: yes }] : []),
    ...(changes.length ? [{ label: i18n.t(($) => $.game.codeCards.rows.changes), value: listText(changes) }] : []),
    ...(effect.tags?.length ? [{ label: i18n.t(($) => $.game.codeCards.rows.tags), value: listText(effect.tags) }] : []),
    ...(effect.hidden ? [{ label: i18n.t(($) => $.game.codeCards.rows.hidden), value: yes }] : []),
    ...comesFromRows(sources),
  ];
}

const effectDetails = (record: CodeEffectRecord): Pick<CodeCard, 'description' | 'rows' | 'item'> => ({
  ...(record.effect.description ? { description: record.effect.description } : {}),
  rows: effectRows(record),
  item: { kind: 'effect', effectId: record.effect.id },
});

/** `self`, `owner` and `persona` as the lookup's world holds them, laid over their surface card. */
function boxGlobal(card: CodeCard, lookup: CodeWorldLookup, options: SurfaceAnalysisOptions): CodeCard {
  switch (card.signature.path) {
    case 'self': {
      const held = lookup.heldSelf();
      if (held) {
        const { description, ...details } = heldDetails(held);
        return { ...card, ...details, ...(description ? { recordDescription: description } : {}) };
      }
      // A trait script's `self` is its trait, as its owner's map keys it.
      if (options.surface.selfIs === 'trait') {
        const record = options.selfName ? lookup.trait({ route: options.owner ? 'owner' : 'world' }, options.selfName) : null;
        return record ? { ...card, ...traitDetails(record) } : card;
      }
      // A world script's `self` is empty, so its card keeps the surface line and names no stat.
      if (options.surface.selfIs === 'empty') return card;
      const record = lookup.self();
      const { rows = [], item } = statDetails(record);
      const value = record.scope
        ? i18n.t(($) => $.game.codeCards.statScoped, { name: record.stat.name, kind: scopedKind({ kind: 'stat', scope: record.scope }) })
        : record.stat.name;
      return { ...card, rows: [{ label: i18n.t(($) => $.game.codeCards.rows.stat), value }, ...rows], ...(item ? { item } : {}) };
    }
    case 'persona': return {
      ...card,
      description: [card.description, i18n.t(($) => $.game.codeCards.libraryPersonaNote)].filter(Boolean).join(' '),
      rows: [{ label: i18n.t(($) => $.game.codeCards.rows.canPlay), value: listText(lookup.persona()) }],
    };
    // A world script's `owner` is empty too, and its surface line says so.
    case 'owner': return options.surface.selfIs === 'empty' ? card : ownerCard(card, lookup.owner());
    default: return card;
  }
}

function ownerCard(card: CodeCard, owner: CodeOwnerRecord | null): CodeCard {
  switch (owner?.kind) {
    case undefined: return card;
    case 'empty': return { ...card, description: i18n.t(($) => $.game.codeCards.ownerEmpty) };
    case 'blueprint': return { ...card, rows: [ownersRow(owner.owners)] };
    // The entity is a world name, so its own description replaces the global's line (T16-1).
    case 'entity': return { ...card, ...entityDetails(owner.entity) };
  }
}

/** The six dayparts `clock.daypart` can hold, in the order a day runs. */
const DAYPARTS: CodeCardValues = { values: DAYPART_OPTIONS.map((text) => ({ text })), more: 0 };

const fromEntry = (
  entry: SurfaceEntry, kind: CodeCardKind, path: string, span: { from: number; to: number },
): CodeCard => ({
  ...span,
  signature: { kind, path, type: entry.detail },
  ...(entry.access ? { access: entry.access } : {}),
  description: entry.info,
});

/**
 * The card for the completion option labelled `label`, read as the code the option would make: the label
 * replaces `replaces`, and the card is the one for the name it spells. Null where the label is no name a
 * card describes, as with a keyword.
 */
export function completionCard(
  code: string,
  replaces: { from: number; to: number },
  label: string,
  options: SurfaceAnalysisOptions,
): CodeCard | null {
  // A key typed inside a string has no closing quote yet, and the tree reads an open string as no key at all.
  const quote = code[replaces.from - 1];
  const close = quote === '"' || quote === "'" ? quote : '';
  const taken = code.slice(0, replaces.from) + label + close + code.slice(replaces.to);
  return codeCard(taken, replaces.from + Math.floor(label.length / 2), options);
}

/** The slot's type as the template wrote it: a choice keeps its options. */
const slotTypeText = (slot: { type: string; options?: string[] }) =>
  slot.options?.length ? `${slot.type}(${slot.options.join('|')})` : slot.type;

/** How the code declared the name at `at`, read from where the declaration is in the tree. */
function declarationKind(code: string, at: number): DeclarationKind {
  for (let node: SyntaxNode | null = parseCode(code).resolveInner(at, 1); node; node = node.parent) {
    switch (node.name) {
      // A parameter reaches its ParamList first, so a FunctionDeclaration here is the function's own name.
      case 'FunctionDeclaration': return 'function';
      case 'ClassDeclaration': return 'class';
      case 'ParamList': case 'CatchClause': return 'parameter';
      case 'VariableDeclaration': case 'ForOfSpec': case 'ForSpec': case 'ForInSpec': {
        const keyword = /\b(const|let|var)\b/.exec(code.slice(node.from, at));
        if (keyword) return keyword[1] as DeclarationKind;
        break;
      }
    }
  }
  return 'var';
}

const withScope = (card: CodeCard, scope: CodeItemScope | undefined): CodeCard =>
  (scope ? { ...card, signature: { ...card.signature, scope } } : card);

/** The card for the name at `pos`, or null where the code names nothing a card can describe. */
export function codeCard(code: string, pos: number, options: SurfaceAnalysisOptions): CodeCard | null {
  const found = resolveCodeName(code, pos, options);
  if (found?.kind !== 'text') return nameCard(code, found, options);
  const reading = options.lookup?.text(found);
  // Without the world's lists, a place that takes one kind still shows its signature.
  if (reading === undefined) return nameCard(code, bareTextName(found), options);
  return reading && textCard(code, found, reading, options);
}

const textCardKind: Record<TextCardKind, CountedKind> = {
  stat: 'stat', trait: 'trait', placeholder: 'placeholder', entity: 'entity', dictionary: 'dictionary', dictionaryEntry: 'entry',
  location: 'location', worldOption: 'worldOption', item: 'item', currency: 'currency', effect: 'effect', skill: 'skill',
  body: 'body', equipSlot: 'equipSlot',
};

const countsRow = (counts: readonly KindCount[]): CodeCardRow => ({
  label: i18n.t(($) => $.game.codeCards.rows.sameName),
  value: formatList(counts.map(([kind, count]) => sameNameValue(textCardKind[kind], count)), 'unit'),
});

/** The signature where the entries sit in several lists, so no one owner leads the path. */
function splitSignature(kind: CountedKind, key: string): CodeCardSignature {
  // No map holds a Body or a Slot.
  if (kind === 'body' || kind === 'equipSlot') return { kind, path: key, type: equipmentRoot[kind].type };
  /* eslint-disable i18next/no-literal-string -- script map and type names */
  const [map, type] = kind === 'stat' ? ['stats', 'Stat'] : kind === 'trait' ? ['traits', 'Trait'] : ['placeholders', 'Placeholder'];
  /* eslint-enable i18next/no-literal-string */
  return { kind, path: keyPath(map, key), type };
}

function textCard(
  code: string, found: Extract<ResolvedCodeName, { kind: 'text' }>, reading: NonNullable<TextReading>, options: SurfaceAnalysisOptions,
): CodeCard | null {
  const span = { from: found.from, to: found.to };
  if ('owners' in reading) return { ...span, signature: splitSignature(reading.kind, found.key), rows: [ownersRow(reading.owners)] };
  if ('kinds' in reading) {
    const kinds = reading.kinds.map((kind) => textCardKind[kind]);
    const signature = kinds.length > 1 ? { kind: kinds[0], kinds, path: found.key } : splitSignature(kinds[0], found.key);
    return { ...span, signature, rows: [countsRow(reading.counts)] };
  }
  const card = nameCard(code, reading.name, options);
  if (!card) return null;
  if (reading.clash) return { ...span, signature: card.signature, ...(card.access && { access: card.access }), rows: [countsRow(reading.clash)] };
  if (!reading.counts) return card;
  const label = i18n.t(($) => $.game.codeCards.rows.sameName);
  return { ...card, rows: [...(card.rows ?? []).filter((row) => row.label !== label), countsRow(reading.counts)] };
}

function nameCard(code: string, name: ResolvedCodeName | null, options: SurfaceAnalysisOptions): CodeCard | null {
  // A misspelled name is the diagnostic's to explain, not a card's.
  if (!name || isUnknownEntry(name, options)) return null;
  const span = { from: name.from, to: name.to };
  const world = (kind: CodeCardKind, path: string, type: string): CodeCard => ({ ...span, signature: { kind, path, type } });
  switch (name.kind) {
    case 'global': {
      const entry = [...options.surface.globals, ...options.surface.builtins].find((candidate) => candidate.name === name.key);
      const base = entry ? fromEntry(entry, 'global', entry.name, span) : null;
      const target = entry && options.surface.guide?.[entry.name];
      const card = base && target ? { ...base, links: [{ id: 'guide' as const, target }] } : base;
      return card && options.lookup ? boxGlobal(card, options.lookup, options) : card;
    }
    case 'member': {
      // A member the value doesn't carry gets no card, though the resolver read the value as a stat.
      const entry = memberEntries(name.of, options)?.find((candidate) => candidate.name === name.key);
      if (!entry) return null;
      const card = fromEntry(entry, isMethodEntry(entry) ? 'method' : 'property', `${memberRootName(name.of)}.${entry.name}`, span);
      return name.of.is === 'clock' && entry.name === 'daypart' ? { ...card, allowedValues: DAYPARTS } : card;
    }
    case 'stat': {
      // eslint-disable-next-line i18next/no-literal-string -- a script path and type name
      const card = world('stat', keyPath(`${ownerPrefix(name.owner)}stats`, name.key), 'Stat');
      const record = options.lookup?.stat(name.owner, name.key);
      return record ? keyCard(card, 'stat', record.sameName, () => statDetails(record), record.scope) : card;
    }
    case 'trait': {
      // eslint-disable-next-line i18next/no-literal-string -- a script path and type name
      const card = world('trait', keyPath(`${ownerPrefix(name.owner)}traits`, name.key), 'Trait');
      const record = options.lookup?.trait(name.owner, name.key);
      if (!record) return card;
      return keyCard(card, 'trait', record.trait ? record.sameName : undefined, () => traitDetails(record), record.trait ? record.scope : undefined);
    }
    case 'placeholder': {
      // eslint-disable-next-line i18next/no-literal-string -- a script path and type name
      const card = world('placeholder', name.path.reduce(keyPath, `${ownerPrefix(name.owner)}placeholders`), 'Placeholder');
      const { lookup } = options;
      if (!lookup) return card;
      // Only the box knows which item its `self` is.
      if (name.owner.route === 'self') {
        const held = lookup.heldPlaceholder(name.path);
        // A name the item lacks gets no card.
        if (!held) return held === null ? null : card;
        return keyCard(card, 'placeholder', held.count > 1 ? { count: held.count } : undefined, () => placeholderDetails(held.record), held.record.scope);
      }
      // A route that reaches two or more entities follows Q37 (T15-1).
      const reached = reachedEntities(name.owner, options);
      const placeholder = reached.length < 2 && placeholderAt(name.owner, name.path, options);
      const record = reached.length > 1
        ? lookup.ownedPlaceholder(reachedPlaceholderOwners(name.owner, name.path, options, reached))
        : placeholder && lookup.placeholder(placeholder);
      if (!record) return card;
      const count = reached.length > 1 ? 1 : placeholderNameCount(name.owner, name.path, options);
      return keyCard(card, 'placeholder', count > 1 ? { count } : undefined, () => placeholderDetails(record), record.placeholder ? record.scope : undefined);
    }
    case 'entity': {
      // eslint-disable-next-line i18next/no-literal-string -- a script path and type name
      const card = world('entity', keyPath('entities', name.key), 'Entity');
      const record = options.lookup?.entity(name.key);
      return record ? keyCard(card, 'entity', record.sameName, () => entityDetails(record)) : card;
    }
    case 'dictionary': {
      // eslint-disable-next-line i18next/no-literal-string -- a script path and type name
      const card = world('dictionary', keyPath('dictionaries', name.key), 'Dictionary');
      const record = options.lookup?.dictionary(name.key);
      return record ? keyCard(card, 'dictionary', record.sameName, () => dictionaryDetails(record)) : card;
    }
    case 'dictionaryEntry': {
      // eslint-disable-next-line i18next/no-literal-string -- a script path and type name
      const card = world('entry', keyPath(`${keyPath('dictionaries', name.dictionary)}.entries`, name.key), 'DictionaryEntry');
      const entries = options.placeholders?.dictionaries?.findLast((book) => book.name === name.dictionary)?.entries;
      const id = entries && namedEntries(entries).get(name.key)?.id;
      const count = entries?.filter((each) => each.name === name.key).length ?? 0;
      const record = options.lookup?.dictionary(name.dictionary);
      const entry = id === undefined ? undefined : record?.dictionary.entries.find((each) => each.id === id);
      if (!entry || !record) return card;
      return keyCard(card, 'entry', count > 1 ? { count } : undefined, () => ({
        rows: [{ label: i18n.t(($) => $.game.codeCards.rows.triggerKeywords), value: listText(entry.key) }],
        item: { kind: 'dictionary', dictionaryId: record.dictionary.id },
      }));
    }
    case 'location': {
      // eslint-disable-next-line i18next/no-literal-string -- a script type name
      const card = world('location', name.key, 'Location');
      const record = options.lookup?.location(name.key, !!name.form);
      // A location the world doesn't have gets no card.
      if (!record) return options.locations && !options.locations.includes(name.key) ? null : card;
      return keyCard(card, 'location', record.sameName, () => locationDetails(record));
    }
    case 'body': {
      const card = world('body', name.key, equipmentRoot.body.type);
      const record = options.lookup?.body(name.key);
      return record ? keyCard(card, 'body', record.sameName, () => bodyDetails(record)) : card;
    }
    case 'equipSlot': {
      const card = world('equipSlot', name.key, equipmentRoot.equipSlot.type);
      const record = options.lookup?.equipSlot(name.key);
      return record ? keyCard(card, 'equipSlot', record.sameName, () => slotDetails(record)) : card;
    }
    case 'worldOption': {
      const record = options.lookup?.option(name.key);
      const type = record ? optionValueType(record.option.type) : undefined;
      // The box's surface says whether its scripts can write an Option.
      const access = options.surface.globals.find((entry) => entry.name === OPTIONS_GLOBAL)?.access ?? 'writable';
      const card: CodeCard = { ...span, signature: { kind: 'worldOption', path: keyPath(OPTIONS_GLOBAL, name.key), ...(type && { type }) }, access };
      // A Preset, or a name the world doesn't have, gets no card.
      if (!record) return options.optionNames && !options.optionNames.includes(name.key) ? null : card;
      return keyCard(card, 'worldOption', record.sameName, () => optionDetails(record));
    }
    case 'currency': {
      // eslint-disable-next-line i18next/no-literal-string -- a script path and type name
      const card = world('currency', keyPath('currencies', name.key), 'Currency');
      const record = options.lookup?.currency(name.key);
      if (!record) return options.currencies && !options.currencies.some((each) => each.name === name.key) ? null : card;
      return keyCard(card, 'currency', record.sameName, () => currencyDetails(record));
    }
    case 'effect': {
      // eslint-disable-next-line i18next/no-literal-string -- a script path and type name
      const card = world('effect', keyPath('effects', name.key), 'Effect');
      const record = options.lookup?.effect(name.key);
      if (!record) return options.effects && !options.effects.some((each) => each.name === name.key) ? null : card;
      return keyCard(card, 'effect', record.sameName, () => effectDetails(record));
    }
    case 'item': {
      // eslint-disable-next-line i18next/no-literal-string -- a script path and type name
      const card = world('item', keyPath('items', name.key), 'Item');
      const record = options.lookup?.item(name.key);
      if (!record) return options.items && !options.items.some((each) => each.name === name.key) ? null : card;
      return keyCard(card, 'item', record.sameName, () => itemDetails(record));
    }
    case 'skill': {
      // eslint-disable-next-line i18next/no-literal-string -- a script path and type name
      const card = world('skill', keyPath('skills', name.key), 'Skill');
      const record = options.lookup?.skill(name.key);
      if (!record) return options.skills && !options.skills.some((each) => each.name === name.key) ? null : card;
      return keyCard(card, 'skill', record.sameName, () => skillDetails(record));
    }
    case 'declared': {
      const line = code.slice(0, name.at).split('\n').length;
      return {
        ...span,
        signature: { kind: declarationKind(code, name.at), path: name.key },
        description: i18n.t(($) => $.game.codeCards.declaredOnLine, { line }),
        // On the declaration itself the caret is already there.
        ...(name.from === name.at ? {} : { links: [{ id: 'goToLine' as const, at: name.at, line }] }),
      };
    }
    case 'slot': {
      // A repeated name reads as its first declaration, as the form does.
      const slot = parseTemplateSlots(code).slots.find((candidate) => candidate.name === name.key);
      if (!slot) return null;
      return {
        ...span,
        signature: { kind: 'slot', path: slot.name, type: slotTypeText(slot) },
        ...(slot.defaultValue !== undefined ? { defaultValue: slot.defaultValue } : {}),
      };
    }
    default: return null;
  }
}
