/** How a World Option reads on its page: one table per type. Its panel has no tabs, so the page has no headings. */
import type { PresetRow, PresetValue, PresetWorldOption, ValuedWorldOption, WorldOption, WorldOptionValue } from '@/types';
import { block, flag, rowText, UNTABBED, variantText, word, type PlainTable, type RowTable, type VariantTables } from './fieldTable';
import { field } from './pageText';
import { skip, temporarySkip } from './skips';

const ID = skip('An id');
const EFFECTS = temporarySkip('13', 'What each value does');
const ROWS = temporarySkip('13', 'The rows of a Preset');

export const PRESET_ROW_FIELDS: VariantTables<PresetRow> = {
  option: { kind: ROWS, optionId: ROWS, value: ROWS },
  trait: { kind: ROWS, traitId: ROWS, ownerId: ROWS, on: ROWS },
  location: { kind: ROWS, locationId: ROWS },
  persona: { kind: ROWS, entityId: ROWS },
};

const choiceValueFields = (fallback: string): RowTable<WorldOptionValue> => ({
  id: ID,
  name: (value) => `- ${value.name}${value.id === fallback ? ' (default)' : ''}`,
  modifiers: EFFECTS,
  placeholderPins: EFFECTS,
  placements: EFFECTS,
});

const PRESET_VALUE_FIELDS: RowTable<PresetValue> = {
  id: ID,
  name: (value) => `- ${value.name}`,
  description: (value) => (value.description.trim() ? `: ${value.description}` : undefined),
  rows: (value, page) => value.rows.map((row) => variantText(PRESET_ROW_FIELDS, row, page)).filter(Boolean).map((row) => `\n  - ${row}`).join(''),
};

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
        const table = choiceValueFields(option.default);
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
      default: block(UNTABBED, (option) => `**Default:** ${option.default ? 'On' : 'Off'}`),
      onPins: EFFECTS,
      offPins: EFFECTS,
      onModifiers: EFFECTS,
      offModifiers: EFFECTS,
      onPlacements: EFFECTS,
      offPlacements: EFFECTS,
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
      min: block(UNTABBED, (option) => `**Range:** ${option.min} to ${option.max}, default ${option.default}`),
      max: { in: 'min' },
      default: { in: 'min' },
      step: temporarySkip('13', 'The step of a number'),
    },
  },
  preset: {
    fields: {
      id: ID,
      name: 'title',
      type: typeWords(),
      mode: word(UNTABBED, presetMode),
      playerDescription: description(),
      values: block(UNTABBED, (option, page) => `**Values:**\n${option.values.map((value) => rowText(PRESET_VALUE_FIELDS, value, page, '')).join('\n')}`),
    },
  },
};
