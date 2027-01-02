/**
 * Every decision on a change to the `World` type closure, oldest first. The type snapshot test fails until the
 * newest entry names the closure's current hash. A change that breaks a prior release's reader records the
 * new world format, with its signals in `worldFormat`; any other change records `additive`.
 */
export type WorldTypeDecision =
  | { hash: string; decision: 'baseline' | 'additive'; note: string }
  | { hash: string; decision: 'format'; format: number; note: string };

/* eslint-disable no-restricted-syntax -- developer record of World type changes */
export const WORLD_TYPE_DECISIONS: readonly WorldTypeDecision[] = [
  { hash: '02d491ff8ddb97b9', decision: 'baseline', note: 'The 3.9.0 shape, world format 14.' },
  { hash: 'd53573cd71791c5c', decision: 'additive', note: 'Effects: the world gains `effects` and an item gains `effectApplies`.' },
  { hash: '0449583423b9a957', decision: 'additive', note: 'Hidden Effects: an Effect gains the optional `hidden`.' },
  { hash: 'cd04263344a66133', decision: 'additive', note: 'Effect tags: an Effect gains `tags`.' },
  { hash: '6683f8a0000db51f', decision: 'format', format: 15, note: 'Timed After Use rows move into Effects; item rows lose `duration`.' },
  { hash: '3e7126d2b8cf62ea', decision: 'additive', note: 'Stack modes: an Effect gains the optional `stackMode` and `maxCopies`.' },
  { hash: '8864d4c457e976d0', decision: 'additive', note: 'Narrator Effects: an Effect gains the optional `tellNarrator`.' },
  { hash: '56c338cf4d7e38fe', decision: 'additive', note: 'Each Turn: an Effect gains the optional `scripts`, and a script timing gains `eachTurn`.' },
  { hash: '21ccfc5b84edbdf6', decision: 'additive', note: 'Effect groups: the world gains `effectGroups`, and an Effect gains the optional `groupId` and `order`.' },
  { hash: '19b479beecfa0992', decision: 'additive', note: 'Effect power: a duration gains `instant`, an Effect gains the optional `perSource`, and an After Use Effect row gains the optional `power`.' },
  { hash: '69dead9ec2ccce7a', decision: 'format', format: 15, note: 'Item rows: `statEffects`, `traitEffects` and `effectApplies` become one `modifiers` list of rows under a When.' },
  { hash: '197803ee0b2904a0', decision: 'format', format: 15, note: 'Trait rows: trait `statChanges` become `modifiers` rows, and the Link override `statChanges` becomes `modifiers`.' },
  { hash: '0f7ef084c2af9240', decision: 'additive', note: 'Trait, Effect and Body rows on traits: a trait row may also grant a trait, apply an Effect or set a Body, and an Effect gains Body rows. Still format 15.' },
  { hash: '72be59e184ddeb46', decision: 'format', format: 15, note: 'Stat Enabled gate: a stat gains the optional `enabledWhen` Requirement Rows, which an older reader would ignore and leave the stat on.' },
  { hash: '1091442ec6afe7d6', decision: 'format', format: 15, note: 'Stat availability moves onto the stat: a stat drops `enabled`, traits and Option values drop their stat toggles, and a stat Link override `enabled` becomes `enabledWhen`. The old fields migrate into `enabledWhen` rows on load.' },
  { hash: '1342ac5a74e04a39', decision: 'format', format: 15, note: 'Effect rows: an Effect\'s `statRows`, `traitRows` and `bodyRows` become one `modifiers` list. The Effects signal covers it; no release stored the three lists.' },
  { hash: '174e8450f9d668a9', decision: 'format', format: 15, note: 'Option rows: an Option value\'s `statChanges` becomes `modifiers`, and a Boolean Option\'s `onStatChanges` and `offStatChanges` become `onModifiers` and `offModifiers`.' },
  { hash: '917dafd28c7160a7', decision: 'additive', note: 'Regen row units: a stat row gains the optional `regenUnit`, the span the editor shows a Regen amount per. The amount stays per hour, so an older reader plays the row the same.' },
  { hash: '2339f6a6ee842680', decision: 'additive', note: 'A World Tool can be offered to the `moveCheck` request. 3.11.1 drops an unknown type from `offeredTo`.' },
  { hash: '216c06062f7560a8', decision: 'additive', note: 'The Tool target list becomes its own alias, `ToolTargetType`, so the Stat Pick request stays out of `offeredTo`. The values are unchanged.' },
  { hash: '0904af9747a30cbf', decision: 'format', format: 16, note: 'Skills: a world gains `skills` and `skillGroups`, and an entity gains its `skills` id list. An older reader would drop the authored Skills on its next save.' },
  { hash: '8ee89f9d5e29df5e', decision: 'format', format: 16, note: 'Grant Skill: a trait, item or Effect row may be of kind `skill` with a `skillId`. An older reader drops one on an Effect and shows one on a trait or an item as an Apply Effect row.' },
  { hash: '88d69d2de9703543', decision: 'additive', note: 'Rename: a Gate holds `Requirement`s and a Requirement holds `Condition`s. Type names only; the stored keys and values are unchanged.' },
  { hash: '3d69ed327ef696d5', decision: 'format', format: 16, note: 'Stat Terms: a Skill\'s stat row and Apply Effect row gain the optional `scale`, which reads the row\'s amount or power as a base. The Skills signal covers it; no release stored Skills.' },
  { hash: 'dd79edb3299e4e5f', decision: 'additive', note: 'A World Tool can be offered to the `itemDescription` request. 3.12.0 drops an unknown type from `offeredTo`.' },
  { hash: 'd92b4ef8e953c5d3', decision: 'additive', note: 'The `offeredTo` type leaves out `descriptionSummary`, which no release let an author pick. The stored values are unchanged.' },
];
/* eslint-enable no-restricted-syntax */
