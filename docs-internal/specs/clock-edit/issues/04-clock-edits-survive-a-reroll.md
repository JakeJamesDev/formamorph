# 04: Clock Edits Survive a Re-roll

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it changes the landing order around the stat re-roll, where a lost or doubled edit hides from the gates.

## What to build

A player waits, then re-rolls the last turn's stats or choices. The wait stays.

- After a stat or choice re-roll of the latest turn, every live clock entry lands again, in list order, from the re-rolled turn's end.
- Each entry keeps its place on the list, and its Undo snapshot becomes the state before its new landing.
- Regen for the turn ticks for the narrated span only; the clock edit's own span ticks once, in its new landing.

Spec: Q14; Implementation Decisions, Re-roll with a live clock entry.

## Acceptance criteria

- [ ] Wait +8h, then a stat re-roll: the clock reads the re-rolled end plus 8h, and regen totals narrated span plus 8h once
- [ ] The same with a choice re-roll
- [ ] Two live clock entries land again in list order
- [ ] Undo of the re-landed entry restores the re-rolled turn's state, not the replaced roll
- [ ] A backward entry lands again as a correction

For you: none.
