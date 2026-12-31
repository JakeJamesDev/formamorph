# 02: Record Character Ids on Each Turn

Status: ready-for-human
Blocked by: 01 — Give Every Reader of Past Names One Module
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: the save shape changes. A wrong or missing id gives a character's past to somebody else, and the save keeps that mistake.
Spec: `docs-internal/specs/turn-participants/spec.md` (The saved field; Who writes the map; The module that reads it; Deleted characters; Q1, Q2, Q6, Q12, Q13)

## What to build

A turn played from now on keeps its characters after an edit in the World Editor. A renamed character stays In Scene and keeps its diary. A deleted character is not described again from old turns. A rebuilt character takes over its past.

- Each stored turn gains the optional map from the spec, with its three states. Every write of a name to a turn updates the map in the same write.
- The map also covers the on-screen list and the player's diary edits.
- The module resolves a name by the spec's lookup, for past turns, the names that Character Mentions adds and the on-screen list, live and in page snapshots.
- A name with no id in the cast takes the id of the one character with the same name, when a turn lands and when a new character gets its description. The rule for earlier turns of a character that a turn introduced is part of this.
- A later write to a turn uses the name that the turn's map gives the character, or a numbered name when another character has it.
- A turn without a map keeps today's snapshot lookup. Ticket 03 fills those turns and removes it.

Not here: old names in a new reply (04), deleted characters in a new reply (05) and anything at the load (03).

⚠️ **This changes the save's export shape.** The map is one optional field on a stored turn, and it is additive. Name it in the landing message.

Grow the two unreleased changelog lines about renames, as the spec's Documents section says.

## Acceptance criteria

Each case plays its turns in this version, then edits the world.

- [x] A character renamed in the World Editor stays In Scene, keeps its diary under the new name, and nobody is described or added for the old name. A stranger in the same reply is described. — `worldEdits.test.ts`, `GameViewer.worldEdits.test.tsx`
- [x] A character deleted in the World Editor leaves In Scene. Nobody is described for it from old turns. Its diary keeps its name. — `worldEdits.test.ts`, `GameViewer.worldEdits.test.tsx`
- [x] A character deleted and built again under the same name has the old turns and diary. It keeps them after a turn lands and it is then renamed. — `worldEdits.test.ts`
- [x] An existing character renamed to a deleted one's name takes over its turns and diary (Q12). — `worldEdits.test.ts`
- [x] A deleted character's turns do not go to a character that only had the name before. — `worldEdits.test.ts`
- [x] With "Guard" deleted, "Guard Captain Ilsa" does not get Guard's turns. — `worldEdits.test.ts` (it also asks for no diary)
- [x] Two characters that swap names keep their own turns and diaries. A script's diary line written to the stored turn after the swap goes to the right character. — `worldEdits.test.ts`
- [x] An After the AI script that swaps two participants leaves their script diary lines with the right characters. — `worldEdits.test.ts`
- [x] A character that is renamed while a gate turns it off has its past when it is on again. — `worldEdits.test.ts` (another character takes the old name meanwhile)
- [x] A persona the player switched away from keeps its turns. A library persona's script diary line stays with it, also when an authored character has the same name. — `worldEdits.test.ts`
- [x] A description that fails on one turn and succeeds on the next, then a regenerate of the second turn: the character is described again. — `GameViewer.worldEdits.test.tsx`
- [x] A spelling that Character Mentions adds is nobody new after a rename. — `worldEdits.test.ts`
- [x] A deleted diary entry stays deleted, and under the right character, after an edit of the story and then a rename. — `GameViewer.worldEdits.test.tsx`
- [x] The on-screen list shows the current name after a rename and no deleted character, live and after a page back. — `worldEdits.test.ts`, `sceneEntities.test.ts`
- [x] A save with the field opens in the save reader of v3.12.0, or the ticket states what was checked instead. — opened and played on in the v3.12.0 game view; see v3.12.0 below
- [x] The rename tests by script, Option and pin pass with no change to what they assert. — `renames.test.ts` and `GameViewer.renames.test.tsx` are not edited and pass

## Landed

**The module's interface.** `TurnParticipants` in `src/lib/turnParticipants.ts`: `nameNow`, `idOf`, `isNew`, `isDeleted` and `namesAt`. Each takes a name and a turn id. The first four take an optional source: `mentions` for a name that Character Mentions adds, and `scene` for a row of the on-screen list. Without a source, the name is one that the turn stored. `refOn` and `characterOn` give a whole character. `turnParticipantsFrom` (`src/lib/gameActions/`) builds the module. The lookup is in `src/lib/turnNameLookup.ts`.

**The writers of the map.** All use the write helpers in `src/lib/characterIds.ts`.

- `startedTurn` (`storedTurn.ts`): an empty map with the first text, so a stopped turn has one too.
- The turn commit (`computeTurnCommit`): participants and diaries.
- A script's diary line (`withCodeLines`), at the commit, in a stat re-roll and between turns.
- The end of a landing (`storeNamesAtEnd` in `turnActions.ts`): the on-screen list, a script's rename in the same turn, then `withAdoptedIds` (`src/lib/adoptedIds.ts`) for names with no id in the cast.
- The background queue: a diary pass (`applyDiary`), and `withAdoptedIds` when a new character gets its description.
- An edit of the story (`rescanSceneOver` in `narrationToolActions.ts`).

**How a reader gets a character's old names (ticket 04).** `savedIdsOf(history).given` lists each name that a turn gave a character id, the latest turn first. It leaves out numbered names. The caller drops the names that a character has now. The comment in `turnParticipantsFrom` ("A stored name with no id is new") marks where ticket 04 turns step 2 on.

**Choices made here**

- The skip of step 2 for a stored name with no id belongs to the caller, as the spec session ruled. The lookup always has step 2, so ticket 03 can use it whole.
- The commit takes the ids from the cast of that moment. A script can rename a participant between the reading and the commit.
- On-screen rows use the full lookup, step 2 included.
- After a swap, an edit of the story reads the text with the names of now. A name that another character holds on that turn gets a number.
- A story edit or a late diary saves no id for a character that a later turn introduced. A re-roll of that later turn drops the character, and a saved id would then read as deleted.
- A turn that fails puts the on-screen list back as the send found it.

**Known limits**

- A stored looser spelling with no id ("Vorn" for "Captain Vorn") can become due after a rename, until ticket 04.
- A character that the player deletes from the discovered list still shows on a page from before the delete, as today.
- `recentParticipants` gives names, and the choices request and the move question match them to the cast by name. With two characters of one name, they can take the wrong one, as today.

**Changelog wording for the close.** This ticket adds no fragment, as the spec session ruled. The two lines become:

- **Describe New Characters no longer adds an entity again after you rename or delete it in the World Editor.** A rename by a script, a World Option or a placeholder pin counts too. World Editor changes count for turns you play in this version. A duplicate already in your save stays until you delete it.
- **An entity you rename during play or in the World Editor keeps its diary and stays In Scene.** An entity you delete and build again under the same name gets its turns and diary back. **Regenerate** for its description, scene images of older turns and stat re-rolls find those turns too.

**Changed fixtures**

- `GameViewer.turnSaveParity.record.json` is recorded again. The only difference is `characterIds: {}` on each stored turn.
- Nine file manifests in `src/lib/__snapshots__` gain `characterIds.ts` and `nameKey.ts`. The save type hash did not change.
- The key list in `computeTurnCommit.test.ts` gains `characterIds`.
- The Background Pass Queue tests wait with `setImmediate`. The file went from 1,768 ms to 35 ms.

**v3.12.0.** A save with the field, written by this code, was opened in the v3.12.0 game view from its tag. It loaded, played one more turn and kept the field on the old turn.

**Not verified**

- No check in the running app. The tests play the turns through the real turn code.

**For you**

- The save's export shape changes: a stored turn gains the optional field `characterIds`. It only adds.

**Mutation check**

- M1 known-debt: the entity window's diary button in `GameViewLayers.tsx` has no test of its own. It uses the tested `diaryOf`.
- M2 known-debt: the page rows of the Player View have no test with a rename. `sceneRowsNow` and `pageTurnId` are tested for a page back.
- M3 test: stay on screen as they were after a turn that fails
- M4 test: finds the character that a script renames later
- M5 known-debt: no test filters a name that Character Mentions adds to a scene turn twice. The queue's own filter is tested.
- M6 known-debt: the mention cards host has no test with a persona.
- M7 test: keeps a diary open while its character is renamed
- M8 known-debt: the mention cards host has no test with an open page.
- M9 test: takes a pooled spelling for the character that a stored spelling under it is
- M10 test: takes a pooled spelling for the character that a stored spelling under it is
- M11 test: asks one diary for a character that a turn names twice
- M12 test: store the current names of a story edit under the names the turn has
- M13 test: numbers the second of two who move to one name
- M14 same-behavior: an entry with a null id has no current name, so the next condition is true for it.
- M15 test: keeps the diary text and the edit of the first where the other has none
- M16 test: keeps the diary text and the edit of the first where the other has none
- M17 test: goes by the name on a turn that has no id for it
- M18 known-debt: only the name of a gated-off character that a script renames in the running turn reads the latest values. No test does that.
- M19 test: lists a renamed character once, under the name the turn has
- M20 test: stores two rows of one character once, revealed when either is
- M21 test: stores two rows of one character once, revealed when either is
- M22 test: stores two rows of one character once, revealed when either is
- M23 same-behavior: a turn that draws an image has a narration, so the fallback never runs.
- M24 test: saves the ids of the names the edit adds, on the edited turn alone
- M25 test: saves the ids of the names the edit adds, on the edited turn alone
- M26 test: stays in the scene and on screen under the new name, and keeps the diary
- M27 same-behavior: a turn that lands has a new id, so it has no diary edits of the player yet. `adoptedIds.test.ts` tests the move of the edits.
- M28 test: keep their script lines when an After the AI script swaps them
- M29 same-behavior: the line only keeps a cache for the same history.
- M30 same-behavior: the line only fills the cache.
- M31 test: stays on screen on a turn that a Stop ended
- M32 same-behavior: the line only fills the cache.
- M33 same-behavior: the snapshot lookup finds no page for an absent turn id.
- M34 known-debt: this branch runs only for a turn with no map and no page snapshot. No test has such a turn.
- M35 known-debt: without the id, the motivation pass finds a diary by the current name. Only two characters of one name would differ.

Broken by hand after the check: M3 (the put-back of the on-screen list), M4 and M17. The named test failed for each.
