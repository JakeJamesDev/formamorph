/** How a Condition reads: one table per kind. No page prints a Condition's words yet. */
import type { TraitRequirement, TraitRequirementRow } from '@/types';
import type { RowTable, VariantTables } from './fieldTable';
import { temporarySkip } from './skips';

const WORDS = temporarySkip('07', 'The words of a Condition');

export const CONDITION_FIELDS: VariantTables<TraitRequirement> = {
  trait: { kind: WORDS, id: WORDS, name: WORDS, owner: WORDS, not: WORDS },
  group: { kind: WORDS, id: WORDS, name: WORDS, owner: WORDS, not: WORDS },
  playingAs: { kind: WORDS, id: WORDS, name: WORDS, not: WORDS },
  stat: { kind: WORDS, id: WORDS, name: WORDS, owner: WORDS, operator: WORDS, value: WORDS, unit: WORDS, not: WORDS },
  item: { kind: WORDS, id: WORDS, name: WORDS, owner: WORDS, status: WORDS, state: WORDS, identity: WORDS, not: WORDS },
  time: { kind: WORDS, dayparts: WORDS, id: WORDS, name: WORDS, owner: WORDS, not: WORDS },
  weather: { kind: WORDS, kinds: WORDS, id: WORDS, name: WORDS, owner: WORDS, not: WORDS },
  opening: { kind: WORDS, openings: WORDS, id: WORDS, name: WORDS, owner: WORDS, not: WORDS },
  option: { kind: WORDS, id: WORDS, name: WORDS, valueId: WORDS, valueName: WORDS, operator: WORDS, value: WORDS, owner: WORDS, not: WORDS },
};

export const REQUIREMENT_ROW_FIELDS: RowTable<TraitRequirementRow> = {
  all: temporarySkip('07', 'The Conditions of a row'),
};
