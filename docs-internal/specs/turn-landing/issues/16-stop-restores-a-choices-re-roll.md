# 16: Stop Restores A Choices Re-Roll

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

A player who presses Stop while a turn's choices re-generate gets the turn's choices back, and nothing from the stopped re-roll reaches a newer turn (Q34).

Found by ticket 03, read from source, not run:

- The Stop takes the branch meant for a new turn. It snapshots the page with the choices cleared, or on a loaded save it flags the turn's AI context entry as aborted.
- The re-roll's cleanup then sets the old choices, also over a newer turn the player has sent since.
- Its quiet replay takes no Stop signal, so it can still patch what a newer turn's scripts read.

- Start with mounted tests that reproduce each part. If a part does not reproduce, record the state read and close that part as a finding.
- A Stop of a choices re-roll puts the turn's own choices back at the press, before the input unlocks, and the page snapshot holds the turn as it was.
- After the Stop, the stopped re-roll writes nothing: no choices, no turn read, no stored-turn patch.
- Use the Stop signal and the guard ticket 03 added for the stat re-roll. The choices re-roll stays outside the Turn Landing (Q4).

## Acceptance criteria

- [ ] A mounted test stops a choices re-roll while its request runs: the choices shown and stored are the turn's own, and paging back and forward shows them. It fails on the code before this ticket, or the Landed section says it did not reproduce and shows the state read.
- [ ] A mounted test stops a choices re-roll, then sends a new turn: the new turn's choices and what its scripts read are its own.
- [ ] A mounted test on a loaded save: the Stop does not flag the turn's AI context entry as aborted.
- [ ] A choices re-roll that completes is unchanged: the existing choices re-roll tests pass untouched.
- [ ] A Stop of a stat re-roll is unchanged: ticket 03's tests pass untouched.
- [ ] Changelog fragment written, under Fixed.
- [ ] World and save `.json` shape unchanged.

For you: re-generate a turn's choices and press Stop at once; check the old choices are back, then send a turn and check its choices are its own.
