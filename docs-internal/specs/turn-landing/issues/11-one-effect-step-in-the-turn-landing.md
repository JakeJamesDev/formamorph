# 11: One Effect Step In The Turn Landing

Status: ready-for-agent
Blocked by: 02, 15
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

The Turn Landing works out a turn's Effect step itself, once, the same way in both modes (Q21). A copy applied during a turn waits for the next turn before its Each Turn script runs, in a stat re-roll as in the turn.

Today the live turn takes the step from the Turn Commit, which reads the Effect copies in the game view before the reveal and works the step out twice when code moves the clock. The stat re-roll works it out in its own code from its own read.

- The landing reads the Effect copies at its start, before the output-run writes, in both modes.
- It works the step out once, at the turn's final end, with the function the Turn Commit uses today. Expiry lands, then the Each Turn scripts run, at the same place in the order as before.
- The Turn Commit stops carrying the Effect step, and the game view stops building its inputs.
- **From ticket 15.** The landing now waits for a render that holds its earlier writes before the Each Turn scripts run, and the view waits again between ticks. Keep both waits where they are. The read of the Effect copies at the landing's start is a different read and comes before any of this turn's writes; say in Landed how the two relate.
- Remove this named mode difference from the module.
- **Check the live read point first.** The live read moves from before the reveal hold to after it. Find out whether the Effect copies can change in between (an item use, an undo, a between-turn script). If they can, send the spec session what changes for the player before the first edit past that point.
- The Turn Pipeline's seams ADR gets a note that the Effect step left the Turn Commit. The Effects spec's R29 wording ("the copies the commit's expiry read") is updated to name the landing's read.

## Acceptance criteria

- [ ] An interface test in both modes: a copy held at the landing's start that the turn outlasts ends, and its stat change is given back.
- [ ] An interface test in both modes: a held copy with an Each Turn script runs it once, reading the turn's final minutes.
- [ ] An interface test in both modes: a copy the output run or the Inventory pass applies during the landing does not run its Each Turn script this turn.
- [ ] An interface test: when After the AI code moves the clock, the step is worked out once, at the final end.
- [ ] Moving the read to after the output-run writes fails the third test. Moving it before the replay in re-roll mode fails a test of a Before-applied copy.
- [ ] The parity test from 02 no longer lists this difference.
- [ ] The existing mounted Effect and Each Turn tests pass untouched.
- [ ] The Turn Commit type no longer carries the Effect step, and its tests for the step move to the landing's interface tests.
- [ ] The Landed section states what the read-point check found.
- [ ] Changelog fragment only if the read-point check found a player-visible change.
- [ ] World and save `.json` shape unchanged.

For you: in a world with a timed Effect and an Each Turn Effect, play a turn that outlasts the timed one, re-roll the stats, and check the Effects tab and log match the turn.
