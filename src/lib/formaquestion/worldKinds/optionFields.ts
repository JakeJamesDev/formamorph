/** How a World Option reads on its page: one table per type. Its panel has no tabs, so the page has no headings. */
import { checkPreset, presetRowTrait, presetTraitTrees, type PresetCheckWorld, type PresetRowIssue, type PresetTraitTrees } from '@/lib/presetCheck';
import { FACET_LABEL } from '@/lib/inventory/effects';
import { resolvedEntityStats } from '@/lib/statLinks';
import { optionStep, snapNumber } from '@/lib/worldOptions';
import type {
  ChoiceWorldOption, OptionModifierRow, PlaceholderPin, Placement, PresetRow, PresetValue, PresetWorldOption, ValuedWorldOption,
  WorldOption, WorldOptionValue,
} from '@/types';
import { block, flag, rowText, UNTABBED, variantText, word, type PlainTable, type RowTable, type VariantTables } from './fieldTable';
import type { PageContext } from './pageContext';
import { field, signed } from './pageText';
import { pinLine } from './pinLines';
import { skip } from './skips';
import { holderName, placementLine } from './startingItems';

const ID = skip('An id');
export const onOffWord = (on: boolean): string => (on ? 'On' : 'Off');

/** The editor's name for an unnamed value, by its place from 1. */
export const numberedValue = (place: number): string => `Value ${place}`;

/** The editor's name for a value: its own, else its numbered one. */
export const valueName = (value: { name: string }, values: readonly { name: string }[]): string =>
  value.name || numberedValue(values.indexOf(value) + 1);

const ownerOf = (row: OptionModifierRow, page: PageContext) =>
  (row.ownerId ? page.world.entities.find((entity) => entity.id === row.ownerId) : undefined);

/** A stat row: "Health Starting Value: +5", an entity's own stat as "Health of Mara". */
const STAT_CHANGE_FIELDS: RowTable<OptionModifierRow> = {
  id: ID,
  kind: { in: 'statId' },
  statId: (row, page) => {
    const owner = ownerOf(row, page);
    const own = owner && resolvedEntityStats({ stats: page.world.stats, statGroups: page.world.statGroups ?? [] }, owner);
    const name = `${page.statName(row.statId, own)}${owner ? ` of ${owner.name}` : ''}`;
    return `${row.facet === 'value' ? `${name} Starting Value` : FACET_LABEL[row.facet](name)}:`;
  },
  ownerId: { in: 'statId' },
  facet: { in: 'statId' },
  amount: signed,
  regenUnit: { in: 'amount' },
};

/** A starting item with who gets it. */
const startingItem = (placement: Placement, page: PageContext): string => {
  const { where } = placement;
  return placementLine(placement, where, page, `Recipient: ${holderName(where, page) ?? 'not set'}`);
};

interface Effects {
  pins?: readonly PlaceholderPin[];
  modifiers?: readonly OptionModifierRow[];
  placements?: readonly Placement[];
}

const part = (label: string, rows: readonly string[]): string =>
  `\n  - ${label}:${rows.length ? rows.map((row) => `\n    - ${row}`).join('') : ' none'}`;

/** One value or state: its three parts, or one line when it has no effects. A plain "none" would claim too much, since a Condition can read the value. */
function valueText(head: string, { pins = [], modifiers = [], placements = [] }: Effects, page: PageContext): string {
  if (!pins.length && !modifiers.length && !placements.length) return `- ${head}: no Placeholder Pins, stat changes or Starting Items`;
  return `- ${head}`
    + part('Placeholder Pins', pins.map((pin) => pinLine(pin, page)))
    + part('Stat Changes', modifiers.map((row) => rowText(STAT_CHANGE_FIELDS, row, page)))
    + part('Starting Items', placements.map((placement) => startingItem(placement, page)));
}

const choiceValueFields = ({ values, default: fallback }: ChoiceWorldOption): RowTable<WorldOptionValue> => ({
  id: ID,
  name: (value, page) => valueText(
    `${valueName(value, values)}${value.id === fallback ? ' (default)' : ''}`,
    { pins: value.placeholderPins, modifiers: value.modifiers, placements: value.placements },
    page,
  ),
  modifiers: { in: 'name' },
  placeholderPins: { in: 'name' },
  placements: { in: 'name' },
});

/** The editor's words for a row's target that is gone; a test pins them to the English catalog. */
export const DELETED: Record<PresetRow['kind'], string> = {
  option: 'a deleted Option', trait: 'a deleted trait', persona: 'a deleted persona', location: 'a deleted location',
};

/** One Preset row: "Size: Big", "Trait Elf: On", "Persona: Mira". */
const presetRowFields = (trees: PresetTraitTrees): VariantTables<PresetRow> => ({
  option: {
    kind: { in: 'optionId' },
    optionId: (row, page) => {
      const option = page.world.options?.find((candidate) => candidate.id === row.optionId);
      if (!option || option.type === 'preset') return DELETED.option;
      const picked = option.type === 'choice' ? option.values.find((candidate) => candidate.id === row.value) : undefined;
      const value = option.type === 'boolean' ? onOffWord(row.value === true)
        : option.type === 'choice' ? picked && valueName(picked, option.values) : String(row.value);
      return value ? `${option.name}: ${value}` : option.name;
    },
    value: { in: 'optionId' },
  },
  trait: {
    kind: { in: 'traitId' },
    traitId: (row) => {
      const found = presetRowTrait(row, trees);
      if (!found) return DELETED.trait;
      return `Trait ${found.trait.name}${found.owner ? ` of ${found.owner.name}` : ''}: ${onOffWord(row.on)}`;
    },
    ownerId: { in: 'traitId' },
    on: { in: 'traitId' },
  },
  location: {
    kind: { in: 'locationId' },
    locationId: (row, page) => {
      const location = page.world.locations.find((candidate) => candidate.id === row.locationId);
      return location ? `Starting Location: ${location.name}` : DELETED.location;
    },
  },
  persona: {
    kind: { in: 'entityId' },
    entityId: (row, page) => {
      const entity = page.world.entities.find((candidate) => candidate.id === row.entityId);
      return entity ? `Persona: ${entity.name}` : DELETED.persona;
    },
  },
});

const checkWorlds = new WeakMap<PageContext, PresetCheckWorld>();

/** One object per build, so the check prepares its setup once for every Preset. */
function presetCheckWorld(page: PageContext): PresetCheckWorld {
  const { world } = page;
  const checked = checkWorlds.get(page) ?? {
    worldOverview: world.worldOverview, entities: world.entities, locations: world.locations,
    connections: world.connections ?? [], traits: world.traits,
    traitGroups: world.traitGroups ?? [], stats: world.stats, statGroups: world.statGroups ?? [], items: world.items ?? [],
    placements: world.placements ?? [], slots: world.slots ?? [], bodies: world.bodies ?? [], options: world.options ?? [],
  };
  checkWorlds.set(page, checked);
  return checked;
}

/** The Preset's values, each row marked where the editor warns that it cannot apply. */
function presetValuesText(option: PresetWorldOption, page: PageContext): string {
  const checked = presetCheckWorld(page);
  const issues: ReadonlyMap<string, readonly PresetRowIssue[]> = checkPreset(option, checked);
  const rows = presetRowFields(presetTraitTrees(checked));
  const table: RowTable<PresetValue> = {
    id: ID,
    name: (value) => `- ${valueName(value, option.values)}`,
    description: (value) => (value.description.trim() ? `: ${value.description}` : undefined),
    rows: (value) => {
      const blocked = new Set(issues.get(value.id)?.filter((issue) => !issue.deleted).map((issue) => issue.row));
      return value.rows.map((row) => `\n  - ${variantText(rows, row, page)}${blocked.has(row) ? " (can't apply)" : ''}`).join('');
    },
  };
  return `**Values:**\n${option.values.map((value) => rowText(table, value, page, '')).join('\n')}`;
}

type OptionOf<K extends WorldOption['type']> = Extract<WorldOption, { type: K }>;
type Untabbed = typeof UNTABBED;

const description = <T extends WorldOption>() => block<T, Untabbed>(UNTABBED, (option) => field('Player Description', option.playerDescription));
const typeWords = <T extends WorldOption>() => word<T, Untabbed>(UNTABBED, (option) => `World Option (${option.type})`);
const hidden = <T extends ValuedWorldOption>() => flag<T, Untabbed>(UNTABBED, 'Hidden', (option) => !option.shownToPlayer);
const midGame = <T extends ValuedWorldOption>() => flag<T, Untabbed>(UNTABBED, 'Player can change it in play', (option) => option.midGame);
const presetMode = ({ mode }: PresetWorldOption): string =>
  (mode === 'snapshot' ? 'Resets unset Options and traits to the defaults' : 'Keeps unset Options and traits');

export const OPTION_FIELDS: { [K in WorldOption['type']]: PlainTable<OptionOf<K>> } = {
  choice: {
    fields: {
      id: ID,
      name: 'title',
      type: typeWords(),
      shownToPlayer: hidden(),
      midGame: midGame(),
      playerDescription: description(),
      values: block(UNTABBED, (option, page) => {
        const table = choiceValueFields(option);
        return `**Values:**\n${option.values.map((value) => rowText(table, value, page, '')).join('\n')}`;
      }),
      default: { in: 'values' },
    },
  },
  boolean: {
    fields: {
      id: ID,
      name: 'title',
      type: typeWords(),
      shownToPlayer: hidden(),
      midGame: midGame(),
      playerDescription: description(),
      default: block(UNTABBED, (option) => `**Default:** ${onOffWord(option.default)}`),
      onPins: block(UNTABBED, (option, page) => `**Values:**\n${[
        valueText(onOffWord(true), { pins: option.onPins, modifiers: option.onModifiers, placements: option.onPlacements }, page),
        valueText(onOffWord(false), { pins: option.offPins, modifiers: option.offModifiers, placements: option.offPlacements }, page),
      ].join('\n')}`),
      offPins: { in: 'onPins' },
      onModifiers: { in: 'onPins' },
      offModifiers: { in: 'onPins' },
      onPlacements: { in: 'onPins' },
      offPlacements: { in: 'onPins' },
    },
  },
  number: {
    fields: {
      id: ID,
      name: 'title',
      type: typeWords(),
      shownToPlayer: hidden(),
      midGame: midGame(),
      playerDescription: description(),
      min: block(UNTABBED, (option) => `**Range:** ${option.min} to ${option.max}, step ${optionStep(option)}, default ${snapNumber(option, option.default)}`),
      max: { in: 'min' },
      default: { in: 'min' },
      step: { in: 'min' },
    },
  },
  preset: {
    fields: {
      id: ID,
      name: 'title',
      type: typeWords(),
      mode: word(UNTABBED, presetMode),
      playerDescription: description(),
      values: block(UNTABBED, presetValuesText),
    },
  },
};
