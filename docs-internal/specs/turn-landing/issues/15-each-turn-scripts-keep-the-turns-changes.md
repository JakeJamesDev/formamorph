# 15: Each Turn Scripts Keep The Turn's Changes

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

In a turn where an Effect's Each Turn script runs, the turn's own stat and trait changes stay (Q34).

Found by ticket 03, reproduced in the test environment only: a second turn's Vigor stayed at 46 where the AI's change, regen and the scripts make 42. The Each Turn step reads the live trait and stat state before the turn's queued writes are rendered, and its landing commits that older state over them. Both modes run the same step. Not checked in a browser.

- **Reproduce in a real browser first**, with a Playwright run against a world that has an Each Turn Effect, a stat change from the AI, regen and a trait switch in one turn. Read the stats after the turn.
- If it does not reproduce in the browser, close the ticket as a test-environment finding: record the browser's values and why the test environment differs. Change no production code.
- If it reproduces, the Each Turn step reads the state the turn's earlier landing steps left, in both modes, and lands over that. Fix it in the Turn Landing or its port, not in the scripts.
- Ticket 11 changes where the Effect step is worked out and waits for this ticket. Leave the place where the Effect copies are read as it is.

## Acceptance criteria

- [ ] The Landed section gives the browser run: the world, the turn, the expected and the read stat values, and whether the fault reproduced.
- [ ] If it reproduced: an interface test shows the Each Turn step lands over the stat and trait state the earlier steps of the same landing left, in both modes. It fails on the code before this ticket.
- [ ] If it reproduced: a mounted test plays two turns with an Each Turn Effect, an AI stat change and regen, and the stat ends at the worked-out value. It fails on the code before this ticket.
- [ ] If it reproduced: the Playwright run passes after the fix, and a trait a script switched in the turn is still switched after the Each Turn step.
- [ ] The existing mounted Each Turn and Effect tests pass untouched.
- [ ] Changelog fragment written, under Fixed, only if it reproduced in the browser.
- [ ] World and save `.json` shape unchanged.

For you: in a world with an Each Turn Effect, play two turns where the AI changes a stat, and check the stat ends where the turn log says.
