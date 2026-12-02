# 11: One Effect Step In The Turn Landing

Status: ready-for-human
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

- [x] An interface test in both modes: a copy held at the landing's start that the turn outlasts ends, and its stat change is given back. (`turnLanding.effects.test.ts`, "ends a held copy the turn outlasts": ended, Strength 7 to 5, its log lines.)
- [x] An interface test in both modes: a held copy with an Each Turn script runs it once, reading the turn's final minutes. (same file, "runs a held copy's Each Turn script once": one call, 4 hours, hour 14. The script's own `args.minutes` is in the mounted tests.)
- [x] An interface test in both modes: a copy the output run or the Inventory pass applies during the landing does not run its Each Turn script this turn. (same file, "neither ticks nor ends a copy the … applies": Inventory pass and After the AI batch in both modes; the output run live only, because a re-roll runs none until ticket 06.)
- [x] An interface test: when After the AI code moves the clock, the step is worked out once, at the final end. (same file, "works the step out once, at the final end", a later and an earlier end; the step function is called once.)
- [x] Moving the read to after the output-run writes fails the third test. Moving it before the replay in re-roll mode fails a test of a Before-applied copy. (both mutations run: after the output run, 8 red with the third test among them; before the replay, exactly the new mounted test in `GameViewer.eachTurn.test.tsx` red.)
- [x] The parity test from 02 no longer lists this difference. (the Q21 test is gone; expiry and ticks joined the shared-arguments test.)
- [x] The existing mounted Effect and Each Turn tests pass untouched. (`GameViewer.eachTurn`, `eachTurnLanding`, `effects`, `reroll*`: green, only one test added.)
- [x] The Turn Commit type no longer carries the Effect step, and its tests for the step move to the landing's interface tests. (types and function in `turnEffects.ts`; every commit case has a counterpart in both modes.)
- [x] The Landed section states what the read-point check found. (below.)
- [x] Changelog fragment only if the read-point check found a player-visible change. (none, by Q39: Effects are unreleased.)
- [x] World and save `.json` shape unchanged. (`TurnCommit`, its context and the saved landing are runtime only.)

## Landed

**Read-point check (Q39).** Read from source, not run. The live read moved from before the reveal hold to after it, and the Effect copies can change in between, but only through a script run nobody awaits. Item use, trait toggles, Options, persona, travel, undo and manual stat edits are locked while a turn runs. An early Go settles no copy. The Before the AI, On Call and During AI Output runs land outside the hold.

Three sources of such a run:

- A When Used or switch run the player's action started before Send, still waiting on a question. Send does not check for it.
- A switch run that a Before the AI or On Call write fired. The turn does not wait for it.
- A library persona that finishes loading after Send and settles its held copies.

What the player sees, when one lands inside the hold:

| The run | Before | Now |
| --- | --- | --- |
| applies a copy | it waits for the next turn | it counts as held, so it can tick or end this turn, as a Before-applied copy does (R31) |
| moves a held copy's end to inside this turn | the copy ends next turn | the copy ends this turn |
| ends a copy | its tick is skipped | the same |

A save loaded during the hold is out of scope: the live turn already lands over it.

**The two reads.** `readEffects` runs at the landing's start, before any of the turn's writes, and decides which copies end and tick. Ticket 15's `awaitLandedWrites` runs after expiry and before the scripts, so a script that ticks reads the turn's own writes. The view's wait between ticks is unchanged. A tick also checks that its copy is still held at that moment.

**Also changed.** The Effects spec's R31 named the commit's helper, so it was reworded with R29, and R5 has a pointer. The retime's copies come from the same `readEffects` read.

**Not verified**

- The three cases above have no test.
- The output run's case in the re-roll mode: ticket 06 adds that step, and its test row in `turnLanding.effects.test.ts`.

**For you**

- in a world with a timed Effect and an Each Turn Effect, play a turn that outlasts the timed one, re-roll the stats, and check the Effects tab and log match the turn.
