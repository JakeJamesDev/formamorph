# 03: Fill In Ids When an Older Save Loads

Status: ready-for-human
Blocked by: 02 — Record Character Ids on Each Turn
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: a migration of old saves, and concurrency. The Background Pass Queue, a new turn, a re-roll and an edit must wait for a step that can be canceled or can fail.
Spec: `docs-internal/specs/turn-participants/spec.md` (The load; Q5, Q6, Q9; Known gap)

## What to build

A player loads a save from an older version and gets the same protection. A later rename or delete in the World Editor does no harm to its old turns. The load itself adds no duplicates from old turns.

- The fill is the last step of the load, on every load path and for legacy saves, in the order the spec gives.
- It looks a name up in the turn's page snapshots, then through the module's full lookup, old names included. A name that matches nobody gets null, except on the last turn of the loaded save.
- The rule that gives an id to a name with no id in the cast also runs here, on every load.
- The **Background Pass Queue**, a new turn, a re-roll and an edit of a story wait for the fill. A later load cancels it. A failed fill logs and ends the wait.
- The snapshot lookup on each read goes away with its cache and its unit tests. Each behavior those tests cover moves to one of the spec's seams, or the ticket names why it no longer exists.

Do not change how a reply is read. Ticket 04 can run at the same time and owns that.

## Acceptance criteria

- [x] An older save gets its ids on load. The test then renames a character in the world and finds its diary and its place In Scene. **Proof:** `loadIds.test.ts`, "gets its ids, so a later rename in the world keeps the diary and the place In Scene".
- [x] A rename by an Option that only the page snapshots show still gives the right id. **Proof:** `loadIds.test.ts`, "give the right character after an Option gave the name to another one".
- [x] A name that matches nobody gets null on an older turn and is not described. On the last turn it is described. **Proof:** `loadIds.test.ts`, "gives null to a name that matches nobody, and leaves it new on the last turn". `GameViewer.loadIds.test.tsx` sees the description request for the last turn alone.
- [x] A turn that has a map is not filled again. **Proof:** `loadIds.test.ts`, "keeps the map of a turn that has one".
- [x] A gone id and a name with no id each take the id of the character with the same name. The test then renames that character and checks the diary. **Proof:** `loadIds.test.ts`, "takes the id of a character built again under the same name, at the load itself" and "takes the id of a character that gets the name later, after an earlier load found nobody".
- [x] Turns from an older app version beside turns with maps get the right ids after a rename. After a delete, nobody is described for them, also on the last turn. **Proof:** `loadIds.test.ts`, the group "turns of an older version beside turns with maps".
- [x] A legacy save loads and gets its maps. So does a load from another world. **Proof:** `saveActions.test.ts`, "give the turns of a save from before v2.0 a map" and "give the turns of a save of another world its own ids". Each world holds its own Mira.
- [x] With the load's render held back, the queue describes nobody from the loaded turns. A turn sent in that time waits, and the loaded save's real last turn keeps its new character due. **Proof:** `GameViewer.loadIds.test.tsx`, "describes nobody and starts no turn until the turns have their ids, then only the new character of the last turn".
- [x] A second load during the fill leaves only the second save's turns. A fill that throws logs the error, and the queue and a new turn then run. **Proof:** `loadIds.test.ts`, "drops it for a save that loads first, and only that save gets its ids" and "runs it with a console error when the turns cannot get their ids". The queue: `GameViewer.loadIds.test.tsx`, "describes the new character of the last turn when the turns cannot get their ids".
- [x] A save in a world with no placeholder in a character's name reads no page snapshot. **Proof:** `loadIds.test.ts`, "are read once each, and not at all in a world where no name holds a placeholder".
- [x] The fill's time on a long save is measured and stated in the ticket, with and without a placeholder in a name. **Proof:** The numbers are under Landed.

## Landed

**The fill.** `loadedIds` in `src/lib/gameActions/loadIds.ts` is the last step after a load. It calls `withFilledIds` (`src/lib/adoptedIds.ts`), which asks `idToFill` (`src/lib/turnNameLookup.ts`) for each name, then `withAdoptedIds`. A failed fill leaves the turns without a map and logs the error.

**The wait.** The view value `idsPending` is true from the replace of the state until the steps after the load end. The Background Pass Queue reads as busy. A new turn, a rollback, the three re-rolls and a story edit go through `onceIdsFilled`. A later load drops them, and so does the end of the game. A load that fails before it changes anything leaves the wait of an earlier load alone. ADR-0025 has a dated amendment.

**The spec session's rulings (2026-12-31)**

- A looser match is saved only when one character matches and the shorter name is not of everyday words. Any other looser match gets null.
- A name that two characters have now gets null, on the last turn too.
- A name that only a character of a later turn matches stays out of the map.
- A turn with no turn id gets the map and no turn id. `savedIdsOf(history).given` reads those maps too. Its shape and its order did not change.

**Older versions, checked in the tags.** In v2.0.0-Alpha, a stored turn holds `game_text`, `choices` and `stat_changes`. Tags 1.1.4, 1.1.5 and v2.0.0-Alpha have no turn id and no participants on a turn. Both first ship in v2.0.0-Beta. So a turn with no turn id has a name only in its on-screen list.

**Q13 in the fill.** A former or deleted name of everyday words matches only as the whole name. So "Guard Vorn" on the last turn is new after "Guard" is renamed or deleted. The review found this.

**The fill's time.** A synthetic save: 40 characters, turns of 300 words, three names on each turn, one snapshot per turn. Each number is the range of 5 runs on the main PC, in Node.

| Turns | No placeholder in a name | A placeholder in each name |
|---|---|---|
| 500 | 16 to 28 ms | 112 to 191 ms |
| 2,000 | 65 to 92 ms | 394 to 638 ms |

The fill runs in one step. A save that is loaded and saved again does not pay it a second time.

**The removed tests of the past-names lookup**

| Behavior | Where it is now |
|---|---|
| Names at the send and at the end; end before send | `loadIds.test.ts`, "go by the end of the turn, then by its send" |
| Page one from the state before the Opening | The same test, on page one |
| Follows the character, not whoever took the name | `loadIds.test.ts`, "give the right character after an Option gave the name to another one" |
| Skips a snapshot that cannot be read | `loadIds.test.ts`, "are skipped with a warning where a snapshot cannot be read, and the other turns still get their ids" |
| Reads no snapshot where nobody can be renamed | `loadIds.test.ts`, "are read once each, and not at all in a world where no name holds a placeholder" |
| Unknown for a stranger; stays as stored for a character that is gone | `loadIds.test.ts`, "gives null to a name that matches nobody, and leaves it new on the last turn", and the group for older turns beside turns with maps |
| None for a turn that the history does not hold; follows an edit of the world | No longer exists: the fill walks the history once, and no read goes to a snapshot later |
| The queue skips a name the cast had at that turn (`namesAt`) | No longer exists: the saved id or null answers |
| A script renames a character of an older turn (`worldEdits.test.ts`) | `loadIds.test.ts`, "is found by the old name in the scene and in the names Character Mentions adds" |

**Changed fixtures**

- The save fixtures `envelope`, `numericEnvelope`, `resaved-3.9.0` and `resaved-current` are recorded again. Each turn gains `characterIds`, and nothing else changed.
- The scene image test of an older turn now runs the fill first, as a load does.

**Coverage** of the changed modules, before the review fixes: `adoptedIds.ts` 91% of statements, `loadIds.ts` 93%, `saveActions.ts` 93%.

**Changelog wording for the close.** This ticket adds no fragment. The first line changes. The second line stays as ticket 02 wrote it.

- **Describe New Characters no longer adds an entity again after you rename or delete it in the World Editor.** A rename by a script, a World Option or a placeholder pin counts too. In an older save, changes count once you load it and save again. A duplicate already in your save stays until you delete it.
- **An entity you rename during play or in the World Editor keeps its diary and stays In Scene.** An entity you delete and build again under the same name gets its turns and diary back. **Regenerate** for its description, scene images of older turns and stat re-rolls find those turns too.

**Known limits**

- When the player presses Send and then saves a story edit, both before the ids are in, the turn starts first. The edit is still written, during that turn, because a drop would lose the player's text.
- `idToFill` and `meaningOf` both hold the order of the lookup. Their rules for a match that is not certain differ on purpose.

**Not verified**

- No check in the running app. The tests play the turns through the real turn code.
- The fill's time on a phone.

**For you**

- The save's export shape: an older save gains the optional field `characterIds` on its turns when it is loaded and saved again. It only adds.

**Mutation check**

- M1 test: holds the listed actions the player sent with it
- M2 test: stores the edit of a turn that holds plain text as a whole turn
- M3 test: stores the edit of a turn that holds plain text as a whole turn
- M4 test: edits a turn from before turn ids without touching the memory of the others
- M5 test: runs once when the end of the wait makes another view change
- M6 same-behavior: the line before it stops a second run. The call only frees the listener. The retry read caught, but by hand both test files stay green without the line.
