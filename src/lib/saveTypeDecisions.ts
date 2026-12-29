/**
 * Every decision on a change to the `SaveObject` type closure, oldest first. The type snapshot test fails until
 * the newest entry names the closure's current hash. A change that breaks a prior release's save reader records
 * the new save format, with its signals in `saveFormat`; any other change records `additive`.
 */
export type SaveTypeDecision =
  | { hash: string; decision: 'baseline' | 'additive'; note: string }
  | { hash: string; decision: 'format'; format: number; note: string };

/* eslint-disable no-restricted-syntax -- developer records for the type snapshot test: hashes, decision ids and notes; never shown */
export const SAVE_TYPE_DECISIONS: readonly SaveTypeDecision[] = [
  { hash: '24ffd34841a204c5', decision: 'baseline', note: 'The 3.9.0 shape, save format 14.' },
  { hash: 'c3945c9f43ce3153', decision: 'additive', note: 'Effects: a state gains `effects`, and a stat gains `effectDelta`.' },
  { hash: '6dbbe554e8bc4740', decision: 'format', format: 15, note: 'Effects: the Effect ledger, a copy names its item and face, and item rows lose `duration`.' },
  { hash: 'a62ae912aaf8f0cb', decision: 'additive', note: 'Each Turn: a script timing gains `eachTurn`, which only an Effect holds.' },
  { hash: '30875a0d53677822', decision: 'additive', note: 'Modifiers: the unreleased Effect ledger becomes the Modifier ledger (`modifiers`, a copy names its `origin`), and `effectDelta` becomes `modifierDelta`. Still format 15.' },
  { hash: 'b5225c100d07c1fa', decision: 'additive', note: 'Effect power: a Modifier copy gains the optional `power` and `from`.' },
  { hash: '8fa975211f5f29f4', decision: 'format', format: 15, note: 'Item rows: the item ledger keeps first-obtain bookkeeping only; held and timed item rows are Modifier copies, and `itemDelta` folds into `modifierDelta`.' },
  { hash: '4dd7e82a1e93dc1a', decision: 'format', format: 15, note: 'Trait rows: saved traits hold `modifiers` rows, and `appliedTraitValues` become trait copies in the Modifier ledger.' },
  { hash: '65dec987b27a3049', decision: 'format', format: 15, note: 'One write path: a stat drops `aiMaxDelta`, which folds into `baseMax` as an Instant cap move.' },
  { hash: '3780856412c35d18', decision: 'additive', note: 'Trait, Effect and Body rows on traits: trait rows may grant, apply an Effect or set a Body, and a trait-held Effect Copy names its trait as `held`. Still format 15.' },
  { hash: 'a2c188df64ed47e7', decision: 'additive', note: 'Stat Enabled gate: a saved stat copy may carry its world stat\'s `enabledWhen`, which play never reads; the gate reads the world\'s.' },
  { hash: '4ffff452da20c483', decision: 'additive', note: 'Stat availability moves onto the stat: saved stat and trait copies drop `enabled` and `statToggles`, which play never reads; the gates read the world\'s `enabledWhen`.' },
  { hash: 'dfb302db02f78f19', decision: 'additive', note: 'Regen row units: a saved stat row copy may carry `regenUnit`, which play never reads; the amount stays per hour.' },
  { hash: '0d1a0b521c4afa99', decision: 'additive', note: 'Persona switch: a state gains `seededOwnerIds`, the owners whose start was given; absent reads from the persona and the saved picks.' },
  { hash: 'efa92299998363f6', decision: 'additive', note: 'Owned trait rows: an owned trait state gains `modifiers`, the rows each chosen or granted trait applied; absent, a load records the world\'s.' },
  { hash: '211f016396c11319', decision: 'additive', note: 'Departed library personas: a state gains `playedLibraryPersonaIds`, which a load keeps as held owners; absent reads as the persona on load.' },
  { hash: 'c9f19248f1cb2b67', decision: 'additive', note: 'Item delete: an Action List entry may be a `delete` of an Item Instance at a place, which is never told.' },
  { hash: 'c8db3c8369bcc49e', decision: 'additive', note: 'Runtime item slots: a runtime item may carry an Either of `slotRule`; a load drops any other rule.' },
  { hash: '7ade5fa03aef0d2b', decision: 'additive', note: 'Runtime item edit: an Action List entry may be an `edit` of a runtime item, with its changed fields before and after, which is never told.' },
  { hash: 'd43a9e7417b20a17', decision: 'additive', note: 'Hide: a state gains `entityHides`, the entities the player hides, each with its location, and a stored turn\'s `scriptBook` gains `hides`; absent reads as none.' },
  { hash: '64ca168d7c77abd5', decision: 'additive', note: 'Clock edit: an Action List entry may be a `clock` edit, the story clock `from` and `to` in elapsed hours.' },
  { hash: 'c454e3132137d40c', decision: 'additive', note: 'Remove the selector: a save drops `milestoneSelection`, which a load ignores; a prior release reads its absence as no selection.' },
  { hash: 'c298f78b85dbef9b', decision: 'format', format: 16, note: 'Skills: an entity a save holds gains the optional `skills` id list, which an older reader would drop.' },
  { hash: 'c0eb12165a2525a6', decision: 'format', format: 16, note: 'Skill Uses: a state gains `skillCooldowns`, which an older reader would drop, and a save gains `playthroughSeed`. The seed alone is no format signal; absent, a load makes one.' },
  { hash: '9f2e1a9706956195', decision: 'format', format: 16, note: 'Grant Skill: an entity a save embeds may have a trait with a row of kind `skill`. The world signals cover it. The global traits and the applied trait rows a save copies leave it out.' },
  { hash: 'd6118128429801ad', decision: 'additive', note: 'Opening record: a save gains the optional `openingRecord`, the setup a new game opened with and the state and persona from before page one was sent. An older reader ignores it; absent reads as neither part.' },
  { hash: 'f353c00df7567fd0', decision: 'additive', note: 'Queued Skills: an Action List entry may be a `skill` use, which waits for Send while it has no `outcome`, and a sent list gains the optional `before` and `moves`; absent, a regenerate restores `after`.' },
  { hash: 'a659df850c5a7758', decision: 'additive', note: 'Rename: a Gate holds `Requirement`s and a Requirement holds `Condition`s. Type names only; the stored keys and values are unchanged.' },
  { hash: '4ba399d6fcbc5a35', decision: 'additive', note: 'Blocked hit: a sent list gains the optional `blocked`, the queued Skills\' results that came out at 0, which a stat re-roll does not move; absent reads as none.' },
];
/* eslint-enable no-restricted-syntax */
