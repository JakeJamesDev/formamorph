# 09: Re-Roll Re-Makes Script Memory

Status: ready-for-human
Blocked by: 02, 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

After a stat re-roll, what a script wrote to memory under the turn's key matches the re-rolled stats (Q14, Q18, Q35): memory pins, named memory writes, appended memory lines, diary lines and meets. Edits, removals and keep-or-drop verdicts on memory rows are ticket 17's.

Today the re-roll re-makes Code Pins, traits and items, but a script's meets, memory pins, named memory writes, appended memory lines and diary lines stay as the original turn made them.

- In stat re-roll mode the Turn Landing lands the replay's turn-keyed script memory, in the live order: the replayed start and before-box runs, then what the turn's On Call and During AI Output runs wrote, which no replay runs, then the After the AI batch.
- The turn's earlier turn-keyed script memory goes first, also what a run after the batch or a player action between turns wrote.
- The player's own change wins: a script pin or named memory the player edited or deleted stays as it is.
- Replayed scripts read the memories and the met characters of the turn's start.
- **Save shape (Q35).** One optional field on the stored turn. A turn that holds script memory without it re-rolls as before.
- The reset to pre-turn and the restore on Stop (ticket 03) cover memory, so a stopped re-roll puts the turn's memory back.
- Memory edits, removals and verdicts on memory rows stay as the original turn made them until ticket 17.
- **From ticket 07.** When the re-roll starts to merge code writes, only the turn's hours and clock are held at the saved values. The stored turn's hours, the Effect step and the weather would read the replayed minutes. Hold those too, so a replayed clock write changes nothing the re-roll keeps.
- Location, time, scene entities and discoveries stay kept. The AI's own digest and diaries are not touched.
- Remove this named mode difference from the module.

## Acceptance criteria

- [x] An interface test lands a commit in re-roll mode where the script's memory pin differs; the port receives the new pin and the turn's old pin is gone. `turnLanding.memory.test.ts`, "replaces the turn's pin"; the stat-driven case is mounted, "follows the re-rolled stats", red with the old step restored.
- [x] The same for a named memory write, its edit and removal, an appended memory line and a script diary line. Same file.
- [x] A character a script marked as met in the turn is not met after a re-roll whose script does not mark it; one met before the turn or by the narration stays met. Same file, and mounted in `GameViewer.rerollMemory.test.tsx`.
- [x] A memory text, a script pin or a named memory the player edited or deleted before the re-roll is unchanged after it. Mounted "leaves memory texts…" and "leaves an item script's pin…"; `turnLanding.memory.test.ts`.
- [x] A mounted test stops such a re-roll and finds the turn's memory as it was. Two tests: during the stat request, and after the re-roll stored its own memory.
- [x] A replayed After the AI script that advances the clock by a different amount leaves the stored turn's hours, the Effect step's end time and the weather as the turn left them. "change no hours…" and mounted "keeps the turn's time and place…".
- [x] The re-roll makes no port call for location, clock, follower placement or discoveries. Same interface test.
- [x] The move offer clear stays skipped once the re-roll merges code writes. "withdraw no move offer…"; red with the step turned on.
- [x] The parity test from 02 no longer lists Q14 and Q18. Its one row left is Q35, the memory edits ticket 17 removes.
- [x] Changelog fragment written, under Fixed.
- [x] World `.json` shape unchanged; the save shape gains only the field below. Typecheck and the tests of saved turns with and without it.

For you: in a world whose After the AI script pins a memory when a stat is low, play a turn that pins it, re-roll until the stat is not low, and check the pin is gone in the Memory Manager.

## Landed

**Save-shape change (reminder):** the stored turn gains one optional field, absent when its scripts wrote no turn-keyed memory. No migration, no version step.

`scriptMemory?: { kept?, pins?, meets? }`
- `kept`: the memory part (lines, pins, named writes, diary lines, meets) of what the On Call and During AI Output runs wrote.
- `pins`: each script pin as made, `{ place, text, call, later? }`. `place` is the pin's note id, `call` its place in its runs' calls, `later` marks a run after the batch. This is how an edited pin is told from the script's own.
- `meets`: the ids the scripts newly met. The re-roll takes exactly these back, which gives Q35's result without reading the narration's names again.
- `{}` is the marker of a turn that landed only other memory. Measured on built examples: one short pin is 71 bytes; a busy turn (5 pins of 80 characters, 2 of them from a Tool, plus a line, a diary line and a meet) is 1,035 bytes. No played save was measured.

**A stat re-roll removes a pin that a player action's script made after the turn**, since it already undoes that action's trait and item state.

**Not in this ticket:** a script's edits, removals and keep-or-drop verdicts on memory rows stay as the original turn made them (ticket 17).

**One existing mounted test changed (spec session, from Q14 and Q18; an exception to Q6).** In `GameViewer.scriptInventory.test.tsx`, "keeps the turn's location, time, scene entities, memories and diary lines" is now "keeps the turn's location, time and scene entities, and makes its memories and diary lines again". Its location, time, scene entity and discovery assertions are unchanged; its memory half asserts the same writes made again, with none of the original texts left.

**Known gaps:**
- A named memory made in the turn, edited by the player and then rewritten by a script in the same turn loses the player's text, as a rewind does.
- A named memory the turn's scripts did not write follows the live rule: a re-rolled script that writes it writes over the player's text.
- Of two pins with one text, a re-roll that makes only one counts it as the one the player deleted.
- The choices re-roll's scripts still read the memory of the turn's end.

**Not verified:**
- The field's size on a played save.
- During AI Output memory in a mounted game; the interface test covers it.

**For you:**
- In a world whose After the AI script pins a memory when a stat is low, play a turn that pins it, re-roll until the stat is not low, and check the pin is gone in the Memory Manager.
