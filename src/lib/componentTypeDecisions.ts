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
  { hash: '3a217e24b31e2b64', decision: 'additive', note: 'Each Turn: a script timing gains `eachTurn`, which only an Effect holds.' },
  { hash: '0178736eadca9fe6', decision: 'format', format: 13, note: 'Trait rows: trait `statChanges` become `modifiers` rows, and the Link override `statChanges` becomes `modifiers`.' },
  { hash: 'ae76be306736e74a', decision: 'additive', note: 'Trait, Effect and Body rows on traits: a trait row may also grant a trait, apply an Effect or set a Body. Still format 13.' },
  { hash: 'f5367be1afbcef6b', decision: 'format', format: 13, note: 'Stat Enabled gate: an own stat gains the optional `enabledWhen` Requirement Rows, which an older reader would ignore and leave the stat on.' },
  { hash: '1993a9b79b6c7ab6', decision: 'format', format: 13, note: 'Stat availability moves onto the stat: an own stat drops `enabled`, own traits drop their stat toggles, and a stat Link override `enabled` becomes `enabledWhen`. The old fields migrate on read.' },
];

export const DICTIONARY_TYPE_DECISIONS: readonly ComponentTypeDecision[] = [
  { hash: 'b8a04c2ae0bd1831', decision: 'baseline', note: 'The 3.9.0 shape, dictionary format 3.' },
];
