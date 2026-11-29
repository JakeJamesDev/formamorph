/**
 * Every decision on a change to the `Entity` and `Dictionary` type closures, oldest first. The type snapshot
 * test fails until each kind's newest entry names its closure's current hash. A change that breaks a prior
 * release's reader records that kind's new format, with its signals in `componentFormat`; any other change
 * records `additive`.
 */
export type ComponentTypeDecision =
  | { hash: string; decision: 'baseline' | 'additive'; note: string }
  | { hash: string; decision: 'format'; format: number; note: string };

export const ENTITY_TYPE_DECISIONS: readonly ComponentTypeDecision[] = [
  { hash: 'ee01a0add8531f28', decision: 'baseline', note: 'The 3.9.0 shape, entity format 12.' },
];

export const DICTIONARY_TYPE_DECISIONS: readonly ComponentTypeDecision[] = [
  { hash: 'b8a04c2ae0bd1831', decision: 'baseline', note: 'The 3.9.0 shape, dictionary format 3.' },
];
