# 12: Tool Effects Survive A Stat Re-Roll

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

An Effect that a Script World Tool's On Call script applied in a turn is still held after a stat re-roll (Q22).

Today a stat re-roll lays the saved On Call writes on with no script run, and those saved writes carry no Effect writes. The Effect disappears, with its stat changes and traits. The Effects spec named this as a follow-up.

- **Save shape (Q17, Q22).** A saved On Call write carries the script's Effect writes, in the shape ticket 06 added. It is absent when the script wrote none.
- The stat re-roll lays the Effect writes on with the other saved On Call writes, starting at the time the live turn applied them. The copy is held when the landing reads the Effect copies, so it can end or run its Each Turn script that turn, as in the live turn.
- A Tool call saved without Effect writes replays as it does today.
- The Effects spec's named follow-up for this is marked done.

## Acceptance criteria

- [ ] A mounted test plays a turn whose On Call Tool script applies a timed Effect, then re-rolls the stats: the copy, its end time, its stat change and its trait match the turn. It fails on the code before this ticket.
- [ ] The same with an On Call script that removes an Effect: it stays removed after the re-roll.
- [ ] An On Call copy shorter than the turn ends in the turn and in the re-roll, with the same log lines.
- [ ] A saved Tool call without Effect writes re-rolls with no error and no Effect change.
- [ ] A save file with the new data loads; a save file without it loads.
- [ ] No tell or shown image of the Tool call is doubled by the re-roll.
- [ ] Changelog fragment written, under Fixed.
- [ ] The Landed section states the save-shape change.

For you: in a world with a Tool whose On Call script applies an Effect, play a turn where the AI calls it, re-roll the stats, and check the Effect is still on the Effects tab.
