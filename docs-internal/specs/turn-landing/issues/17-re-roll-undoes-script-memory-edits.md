# 17: Re-Roll Undoes Script Memory Edits

Status: ready-for-human
Blocked by: 09
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

After a stat re-roll, a memory row that a script edited, removed or gave a keep-or-drop verdict in that turn matches what the re-rolled scripts do (Q35, second half of Q14).

Read from source by ticket 09, not run: memory text edits, verdicts and notes sit on the save and never rewind with a turn. A script's edit is stored with no mark that a script made it, so nothing can undo it today. Ticket 09 re-makes the turn-keyed memory and leaves these three kinds as the original turn made them.

- **Save shape (Q35).** The stored turn gains one optional undo record: one entry for each memory row and field that the turn's scripts changed, with the value before and the value after. It is an empty list when the scripts changed none, and absent only on a turn saved before the record (Q41). About 0.2 to 1 KB on a busy turn (ticket 09's estimate; measure it).
- The live landing writes the record. It covers every script run that lands on the turn: the timing batches, On Call and During AI Output runs, Each Turn, settle switches, item events, and player-action runs after the turn.
- The stat re-roll first undoes the record: it puts a row's earlier value back only where the row still holds the value the script left. Then the replay's edits, removals and verdicts land, and a new record replaces the old one.
- **The player's own change always wins.** A row the player edited, restored or re-judged since the script's write is left exactly as it is, and the replay does not write over it.
- **Left by ticket 09.** The choices re-roll's scripts still read the memory as it is at the turn's end. They read it, and the met characters (Q41), as at the turn's start, as the stat re-roll's now do, in the view (Q4 stands), with a mounted test that fails first.
- A turn saved without the record re-rolls as it does after ticket 09: edits, removals and verdicts stay.
- A Stop during the re-roll puts the record's rows back as they were (ticket 03's captured state).

## Acceptance criteria

- [x] A mounted test: a script edits a memory row when a stat is low; the turn edits it; a re-roll where the stat is not low leaves the row with its earlier text. It fails on the code before this ticket. `GameViewer.rerollMemory.test.tsx`, "undoes an edit…"; red with the old landing step and reset.
- [x] The same for a script's removal and for a keep-or-drop verdict. Same test's other rows, Custom lines included.
- [x] A row the player edited after the script's edit keeps the player's text through a re-roll. A row the player restored after a script's removal stays restored. "leaves a row the player edited / restored / re-judged…", three re-rolls each.
- [x] A re-roll whose script makes the same edit again ends with the same row and one record entry, not two. "undoes…, and makes it again".
- [x] A stored turn without the record re-rolls with no error and no memory change of these three kinds. "changes no row of a turn saved before the record"; interface test in `turnLanding.memory.test.ts`.
- [x] A save file with the record loads; a save file without it loads. "re-rolls the same from a loaded save"; the existing save tests hold turns without it.
- [x] A stopped re-roll leaves every row as before the re-roll. Two tests: at the stat request, and after the re-roll landed its own rows.
- [x] The Landed section states the save-shape change, with the measured size on a busy turn. Below.
- [x] Changelog fragment written, under Fixed. `turn-landing-17.md`.

For you: in a world whose After the AI script rewrites a memory when a stat is low, play a turn that rewrites it, re-roll until the stat is not low, and check the memory reads as before in the Memory Manager.

## Landed

**Save-shape change (reminder):** additive, inside ticket 09's optional `scriptMemory` on the stored turn. No migration, no version step. World `.json` is unchanged.

- `edits?: { id, before, after, own? }[]`: one entry for each memory row the turn's scripts changed. `before` and `after` hold the row's `verdict`, `edit` (rewrite and deleted flag) and `note` (a Custom line's text), each absent when the row has none. `own` marks a row the player changed between two script writes, whose `before` is the player's.
- **The marker:** an empty `edits` list on a turn whose scripts changed no row. Absent then means only "saved before the record". The landing writes it when its stat code run lands, and that run also lands in a world with no scripts, so every new turn gains it.
- `kept.memoryWrites?`: the row verbs of the On Call and During AI Output runs, which land again after the undo.
- Measured on built examples: the marker is 28 bytes, one verdict 86 bytes, and a busy turn (an 80-character rewrite, a removal, a verdict and a Custom line's edit) 654 bytes. No played save was measured.

**The re-rolled scripts no longer read the turn's own pins that the player changed**, since the turn's start had none. Their verbs on a pin of the turn move to the place that pin lands at.

**Known gaps:**
- A row with no entry follows the live rule: the replay writes over the player's earlier text. Example: a script keeps a row that is already kept, so there is no entry. The player then drops it. A re-roll keeps it again.
- A verb that a panel action's script makes while a re-roll of an unrecorded turn runs is dropped.
- A turn whose stat code run failed, and that landed no other script memory, gets no marker, so its re-roll lands no row verb.
- Read from source, not run: a run after the batch that pins a line and then rewrites it names that pin by the turn's first place, in the live turn too.

**Existing tests changed:** ticket 09's interface tests in `turnLanding.memory.test.ts` and `turnLanding.test.ts`, for the marker and the removed mode difference. No existing mounted expectation changed.

**Not verified:**
- The record's size on a played save.
- Mounted: rows changed by an Each Turn script, a settle switch, a player action, an On Call Tool or a During AI Output script, and the player's change between two script writes. Unit and interface tests cover the On Call, output and between-writes cases; item events are mounted.

**For you:**
- In a world whose After the AI script rewrites a memory when a stat is low, play a turn that rewrites it, re-roll until the stat is not low, and check the memory reads as before in the Memory Manager.
