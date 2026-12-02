# 15: Each Turn Scripts Keep The Turn's Changes

Status: ready-for-human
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

- [x] The Landed section gives the browser run: the world, the turn, the expected and the read stat values, and whether the fault reproduced. _The table below._
- [x] If it reproduced: an interface test shows the Each Turn step lands over the stat and trait state the earlier steps of the same landing left, in both modes. It fails on the code before this ticket. _`turnLanding.test.ts`, "the Each Turn step of a landing"; 5 of 5 fail with the wait removed._
- [x] If it reproduced: a mounted test plays two turns with an Each Turn Effect, an AI stat change and regen, and the stat ends at the worked-out value. It fails on the code before this ticket. _`GameViewer.eachTurnLanding.test.tsx`; 6 of 6 failed on the old code._
- [x] If it reproduced: the Playwright run passes after the fix, and a trait a script switched in the turn is still switched after the Each Turn step. _`e2e/each-turn.spec.ts`, 2 passed; turn 2 starts with Brave on._
- [x] The existing mounted Each Turn and Effect tests pass untouched. _`GameViewer.eachTurn.test.tsx` 14 and `GameViewer.rerollStop.test.tsx` 19 passed, unedited._
- [x] Changelog fragment written, under Fixed, only if it reproduced in the browser. _None written: Each Turn scripts are unreleased, so this is no Fixed entry (spec session ruling)._
- [x] World and save `.json` shape unchanged. _No type or export change in the diff._

For you: in a world with an Each Turn Effect, play two turns where the AI changes a stat, and check the stat ends where the turn log says.

## Landed

The fault **reproduced** in Chromium (Playwright, desktop). World: the White Room fixture with Coin at 60, regen 1, an AI ask of -9 each turn, and a permanent Poison whose Each Turn script takes 1 Coin. The stat re-roll of turn 2 asks -20. Run it with `npx playwright test e2e/each-turn.spec.ts --project=desktop`.

| Run | Read | Expected | Before the fix | After the fix |
| --- | --- | --- | --- | --- |
| After the AI adds 3 and switches Brave | Turn 1 | 54, Brave on | 51, Brave off | 54, Brave on |
| | Turn 2 | 48 | not read | 48 |
| | Re-roll | 37 | not read | 37 |
| No After the AI script | Turn 1 | 51 | 59 | 51 |
| | Turn 2 | 42 | 58 | 42 |
| | Re-roll | 31 | 57 | 31 |

- Cause: scripts run on the main thread, so the landing reached the Each Turn step before React rendered its writes. The step read the older state and committed it whole.
- Fix: the port entry `awaitLandedWrites`, called in both modes after expiry and before the ticks, only with ticks. The hook is `src/lib/useLandedWrites.ts`.
- Q37, second tick: reproduced for Code Pins, lore and Options. The view waits between ticks. The Each Turn run also reads the latest render's gated world, because the landing's own render holds the old Option values.

**Not verified**

- Media writes have no second-tick case.
- The second-tick cases run in the live mode only; the re-roll uses the same port callback.
- Named gaps, read from source: a tick's own item commit and its item scripts still use the landing render's world, and a tick's item scripts read that tick's pins stale. The discard guard is taken after the first wait, so an undo or a loaded save inside that one render of a live turn is not seen.

**For you**

- In a world with an Each Turn Effect, play two turns where the AI changes a stat, and check the stat ends where the turn log says.
