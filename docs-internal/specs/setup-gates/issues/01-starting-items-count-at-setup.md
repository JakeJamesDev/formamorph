# 01: Starting Items Count at Setup

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec fixes the module's questions and inputs, each fault was reproduced, and the new-game table checks the result.

**What to build:** a Starting Location, character or trait that needs a starting item is open at setup when the player starts with that item. Enter World lists the start, preselects the default trait, and the new game starts where the player asked. Both read the new Setup Gates module (Q1, Q2, Q7, Q8, D1, D2, D4; spec, The module).

This ticket owns two things that later tickets use: the module, and every new row of the new-game setup table.

- [x] Setup Gates takes the world and the setup, and answers what the gates read for a set of picks, what each owner's default picks are, what the In-Play World is, and which starts are open. Each world input that a gate can read is a required key. *Checked:* `src/lib/setupGates.ts`; `SetupWorld` has only required keys, and typecheck passes.
- [x] The setup stats sit behind the module. A stat's Enabled gate that needs a starting item is on at setup. The stat effects and granted traits of starting items still do not count (D1). *Checked:* Rows `statGateNeedsStartingItem` and `statGateWithoutItsItem`. D1 by reading: starting items reach the gates only.
- [x] Enter World's trait gates, default picks and start list, Quick Start's default picks, and Preset checks all ask the module. Enter World no longer builds a gate input of its own. *Checked:* Mounted cases, `presetCheck.test.ts`, and the removal of `entryStatsOf` and `entryGateBase`.
- [x] A new game asks the module which starts are open and which Routine applies at the start. The random pick and the fallback rule do not change. *Checked:* The rows start a new game at each open start; `newGameActions.test.ts` recordings pass.
- [x] Start and Quick Start get their first draft from one pure function, which a test calls without mounting the screen. *Checked:* `firstEntryDraft`, called by the two "gives the first draft of" cases.
- [x] The table holds every row that the spec's Testing Decisions list. Each row states its default picks, open starts and cast by hand. Enter World and a new game are compared to them. A row where D7 makes the game differ states the game's own result. *Checked:* `src/test/newGameStart/gateRows.ts`, 24 rows, compared in `setupGates.rows.test.ts`.
- [x] The new rows stay out of the Test Bench's Opening Pool comparison until ticket 03. Say so in one comment where they are left out. *Checked:* Comment in `testBench/opening.newGame.test.ts`.
- [x] A row with an added library character reads a changed copy of that character, not a kept answer. *Checked:* "reads a changed copy of an added character".
- [x] A library persona's or added character's trait that needs an item or a World Option is on in Enter World, at the start and on the next page when the Condition holds. Each place that joins a library character to the world must pass the world's items and Options, or the typecheck fails. *Checked:* Rows `libraryPersonaGatedTrait`, `addedCharacterGatedTrait`, `addedCharacterOptionTrait`; each settles the next page. `LibraryJoinWorld` requires `items` and `options`.
- [x] The Enter World screen has mounted cases for a starting item that opens a default trait and a start, and for Quick Start with the same world. *Checked:* `EnterWorldFlow.test.tsx`, "a starting item that gates world entry".
- [x] The recorded results of the existing setups do not change. *Checked:* `newGameActions.test.ts` and `openingRecord.test.tsx` pass with no changed recording.
- [x] A world with no gates builds no starting items and no setup stats. *Checked:* "builds no starting items and no setup stats for a world with no gates".
- [x] The Landed section gives the time of one trait click in Enter World on a large world, before and after. *Checked:* Below.
- [x] Docs: the Starting Location section of the Locations page and the default-trait text of the Traits page say that starting items count. One changelog fragment. *Checked:* Both World Editor pages and `docs-internal/changelog.d/setup-gates-starting-items.md`.

Callers that this ticket does not move keep the old entry points: the Test Bench, previews and code hover cards (ticket 03), World Doctor (05) and the Opening fold (06). Each ticket deletes an entry point that it leaves with no caller.

For you: give the player a starting item, make a location need it, and start there from Enter World.

## Landed

One trait click in Enter World on Emberwatch (40 traits, median of 10 rounds): 0.93 ms before, 1.11 ms after. Measured on the gate input in a temporary test, before the review fixes.

Added beyond the ticket (spec session ruling): library binds take the world's items and Options.

**Not verified**

- No browser check. The screen cases are mounted tests.
- Adding a library entity to a stored or open world still binds without items and Options (`adoptOwnedTraits`). This is a follow-up, not this ticket.

**For you**

- Give the player a starting item, make a location need it, and start there from Enter World.
