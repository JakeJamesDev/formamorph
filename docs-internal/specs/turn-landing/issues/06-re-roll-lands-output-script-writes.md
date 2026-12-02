# 06: Re-Roll Lands During AI Output Writes

Status: ready-for-human
Blocked by: 02, 11
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

A stat, trait or pin change that a During AI Output script made in a turn is still there after a stat re-roll (Q10).

Today the re-roll resets to pre-turn and never lands those writes again. The narration is not re-rolled, so the scripts that read it do not run again.

- **Save shape (Q17, Q20).** The saved turn gains one optional field: what the turn's During AI Output run wrote, in the shape a saved On Call write uses. The live landing stores it. It is absent when the run wrote nothing. Scene writes are left out, as for On Call writes.
- **Effect writes (Q22).** The saved-write shape gains the script's Effect writes: applies and removals, absent when there are none. This ticket owns that addition; ticket 12 uses it for On Call writes. The re-roll lays them on at the turn's end time, as the live turn applies a During AI Output Effect.
- The stat re-roll lands the saved writes at the same point of the order where the live mode lands the output run, with no script run. That point is after the landing reads the Effect copies (Q21), so an Effect the output run applied does not run its Each Turn script this turn in either mode.
- **From tickets 09 and 11.** The output run's memory writes are already kept on the turn, in ticket 09's script memory field; this ticket's field leaves memory out. Ticket 11 left one test row for this ticket: the output run's case in re-roll mode, in the landing's Effect tests.
- A turn saved without the field re-rolls as it does today.
- Remove this named mode difference from the module.

## Acceptance criteria

- [x] An interface test lands a commit live with During AI Output writes, then lands the stored turn in re-roll mode; the same stat, trait and pin writes reach the port in both. It fails on the code before this ticket. `turnLanding.test.ts`, "Q10: lands the stored turn's output writes through the port again" (the port gets the same list); red with the hand-over removed. The writes' effect on the game is mounted: `GameViewer.rerollOutput.test.tsx`, "lands them again, once".
- [x] An Effect a During AI Output script applied is held after a stat re-roll, with the same end time as after the turn, and its Each Turn script did not run in either mode. The live-only test of this case in the Each Turn test file gains its re-roll half. `GameViewer.eachTurn.test.tsx`, "ends a During AI Output copy…" (with an Each Turn script that must not run) and "keeps a copy … removed removed"; the output row in `turnLanding.effects.test.ts` runs in both modes.
- [x] The stored turn carries the field after a live landing with output writes, and omits it when the run wrote nothing. `turnLanding.test.ts` "stores no output writes…"; mounted "stores one entry…" and "stores no field…".
- [x] A stored turn without the field re-rolls with no output writes and no error. Interface: no `landOutputRun` call. Mounted: "lands none for a turn saved before the field".
- [x] A save file with the new field loads; a save file without it loads. Mounted: "lands the writes of a loaded save" (autosave, reload, re-roll); without it, the existing `GameViewer.bundledSaves` tests.
- [x] The parity test from 02 no longer lists this difference. The Q10 row and `LandingSteps.outputRun` are gone.
- [x] Changelog fragment written, under Fixed. `turn-landing-06.md`.
- [x] The Landed section states the save-shape change: field name, shape, when absent. Below.

For you: in a world with a During AI Output script that turns a trait on, play a turn where it fires, re-roll the stats, and check the trait is still on.

## Landed

**Save-shape change (reminder):** one optional field on the stored turn, and one on the saved-write shape. No migration, no version step.

- `outputWrites?: { name, owner?, writes: SavedScriptWrites }[]`, one entry per During AI Output script run or Tool call that wrote, in run order (Q42). `name` is the stat's, trait's, script's or Tool's. `owner` is the scope of the stat or trait whose script wrote: an entity id, or null for global; absent for a world script and a Tool. Absent when the run wrote nothing.
- `SavedScriptWrites.effects?`: Effect applies and removals, in write order; absent when none. Only `outputWrites` entries store it. On Call saving leaves it out until ticket 12.
- Size, on built examples: one stat write 152 bytes; one entry with a stat, a pin and a trait 308; a script that writes a stat on each of 40 sentences 5,378. No played save was measured.

**Choices re-roll (Q43).** It lays the saved writes on quietly between the On Call writes and the Inventory pass, at the turn's first end time. Scripts-Reference is reworded, and Script Run Order Q51 carries the note.

**One existing mounted test changed (exception to Q6, Q43).** `GameViewer.onCallItems.test.tsx`, "reads no item a During AI Output script wrote…" expected "Held 0"; it now expects "Held 1" under a new name.

**For ticket 18.** `replayToAfter` now returns `optionValues`, the World Option values its replay left; the output replay reads it.

**What the re-roll's stat request reads that the live request could not** (`GameViewer.tsx`, `requestStats` in `handleRegenerateStats`):
- Entity stats read the Inventory pass's state when the pass landed (`askedOwners`), and through it the output writes. No difference in the request's text was observed: a mutation that always reads the output state changes no test.
- When neither the replay's runs nor the output run wrote a stat, trait or pin, `contextValues` and `globalStatsRef` read the game at the click: the turn's end. A turn with saved output writes now reads the pre-turn state instead; a turn without them is unchanged.

**Known gaps and findings:**
- A base Body write from an On Call or output run is lost in a re-roll (Q42).
- Live, After the AI does not read the stat change of an Effect that was the output run's only write, unless an Inventory pass landed; the stat re-roll matches. A choices re-roll's After scripts read it (read from source, not run).
- Live, an On Call call in the middle of the reply drops the stat and trait writes that earlier sentences made (`onCallLanded` takes the Tool's state whole). Their saved entries remain, so a re-roll brings them back. Read from source, not run.
- Live, when an On Call Tool wrote and the output run only applied an Effect, the Inventory pass starts from the Tool's state and loses that Effect's stat change. The re-roll keeps it. Read from source, not run.
- A replay's nested switch and item scripts read the place of the After the AI batch, and the clock without On Call advances. A replayed On Call write's own nested scripts read the clock at the turn's end (as before this ticket).

**Not verified**
- The field's size on a played save.
- The gaps marked read from source.

**For you**
- in a world with a During AI Output script that turns a trait on, play a turn where it fires, re-roll the stats, and check the trait is still on.
