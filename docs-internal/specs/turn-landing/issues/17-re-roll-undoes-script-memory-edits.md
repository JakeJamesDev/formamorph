# 17: Re-Roll Undoes Script Memory Edits

Status: ready-for-agent
Blocked by: 09
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

After a stat re-roll, a memory row that a script edited, removed or gave a keep-or-drop verdict in that turn matches what the re-rolled scripts do (Q35, second half of Q14).

Read from source by ticket 09, not run: memory text edits, verdicts and notes sit on the save and never rewind with a turn. A script's edit is stored with no mark that a script made it, so nothing can undo it today. Ticket 09 re-makes the turn-keyed memory and leaves these three kinds as the original turn made them.

- **Save shape (Q35).** The stored turn gains one optional undo record: one entry for each memory row and field that the turn's scripts changed, with the value before and the value after. It is absent when the scripts changed none. About 0.2 to 1 KB on a busy turn (ticket 09's estimate; measure it).
- The live landing writes the record. It covers every script run that lands on the turn: the timing batches, On Call and During AI Output runs, Each Turn, settle switches, item events, and player-action runs after the turn.
- The stat re-roll first undoes the record: it puts a row's earlier value back only where the row still holds the value the script left. Then the replay's edits, removals and verdicts land, and a new record replaces the old one.
- **The player's own change always wins.** A row the player edited, restored or re-judged since the script's write is left exactly as it is, and the replay does not write over it.
- **Left by ticket 09.** The choices re-roll's scripts still read the memory as it is at the turn's end. They read it as at the turn's start, as the stat re-roll's now do, in the view (Q4 stands), with a mounted test that fails first.
- A turn saved without the record re-rolls as it does after ticket 09: edits, removals and verdicts stay.
- A Stop during the re-roll puts the record's rows back as they were (ticket 03's captured state).

## Acceptance criteria

- [ ] A mounted test: a script edits a memory row when a stat is low; the turn edits it; a re-roll where the stat is not low leaves the row with its earlier text. It fails on the code before this ticket.
- [ ] The same for a script's removal and for a keep-or-drop verdict.
- [ ] A row the player edited after the script's edit keeps the player's text through a re-roll. A row the player restored after a script's removal stays restored.
- [ ] A re-roll whose script makes the same edit again ends with the same row and one record entry, not two.
- [ ] A stored turn without the record re-rolls with no error and no memory change of these three kinds.
- [ ] A save file with the record loads; a save file without it loads.
- [ ] A stopped re-roll leaves every row as before the re-roll.
- [ ] The Landed section states the save-shape change, with the measured size on a busy turn.
- [ ] Changelog fragment written, under Fixed.

For you: in a world whose After the AI script rewrites a memory when a stat is low, play a turn that rewrites it, re-roll until the stat is not low, and check the memory reads as before in the Memory Manager.
