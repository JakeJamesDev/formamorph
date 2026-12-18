# 05: Yield, Stop Checks, Preload and Action Queue

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: concurrency inside the Script Landing; an interleave bug writes into a closed game or overwrites a player's mid-turn action.

**What to build:** The Script Chain gives the browser a frame between runs, and the page keeps drawing on many-runs worlds (Stage 1). The 50 ms gate goes on for the first fixture.

- Yield with `scheduler.yield()` where present, a MessageChannel post otherwise. The budget keeps the longest slice under about 33 ms.
- The yield and its clock sit behind an injectable port in the chain's loop, so tests force a yield after run N.
- Stop checks at each yield: unmounted, the play signal, the re-roll signal; for During AI Output runs, the output run's round.
- Panel actions that write the playthrough during a Script Landing queue and apply when it ends, in click order (Q6).
- The sync engine preloads when a game with Scripts mounts; the Asyncify engine too when any Script names `player`.
- Correct the **Script Landing** glossary line about the Test Bench.

- [x] The first fixture's E2E gate fails when the longest slice on the second turn exceeds 50 ms, and passes with the yield in. Verified: `e2e/perf/script-landing-chain.spec.ts` gates `longestSliceMs <= 50` on turn 2. Green at 25–27 ms (two runs); red at 540 ms with the yield's `due` mutated to false.
- [x] Interleave tests: a panel stat write, an inventory write and an equip wait and apply after the landing; a save waits or captures the pre-chain state; an unmount stops the chain and nothing writes after; a Stop during the live After landing does not cancel it; a retract stops a During AI Output run's chain. Verified: `actionListLanding.test.ts` (Q6 describe: stat, drop and equip in click order; undo and unlisted; a re-hold keeps order; a load drops them), `scriptLanding.interleave.test.ts` (unmount and re-roll at a yield; a write and a save wait and the save reads the landed state), `scriptLandingBetweenTurns.test.ts` (an item run holds), `turnActions.test.tsx` (a Stop at the After chain's yield commits all three writes; a send waits behind the hold), `outputRun.test.ts` (a retract at the yield runs 1 of 3), `onCallRunner.test.ts`, `pageHistoryActions.test.ts`. Each guard was mutation-tested.
- [x] Every fake-timer suite that reaches a Script Chain runs green, and no MessageChannel port holds a test process open. Verified: 11 fake-timer game suites green (185 tests, 15.7 s); `scriptChainPace.test.ts` checks that the yield closes its port and that fake timers do not hold it. Prepare runs every affected suite.
- [x] The first turn of a session pays no engine load in the recorder's numbers. Verified: the E2E gate asserts `engineLoadMs` 0 on turn 1, after the game's preload; it fails when no preload started.
- [x] The Landed section records the yield's render cost on the second fixture. Verified: `e2e/perf/script-landing-big.spec.ts` on the rebase onto ticket 04; numbers below.
- [x] From ticket 03: each yield the seam makes calls the slice recorder's break, and two chains that overlap in time (a During AI Output run and an On Call run) record their slices and host time apart. Verified: `statCodeTurn.yield.test.ts` (each yield breaks the slice; overlapping output and After chains keep their own runs) and `devScriptSlices.test.ts` (overlap, engine load, take once). Mutating the break or the chain's `enter` fails them.

## Landed

First fixture, headless Chromium on the dev server, two runs. Second turn: longest slice 25.4 and 26.7 ms (was 526 ms). After the AI chain 546–584 ms over 26–27 slices; Before the AI 259–292 ms. Landing long tasks: After about 124 ms; largest frame gap 116–150 ms. Engine load 0 on both turns.

Second fixture, turn 2, against ticket 04's numbers without the yield: Before the AI chain 772 ms in 7 slices (was 902 ms in one), After the AI 607 ms in 9 (was 808 ms). Largest long task 228 and 236 ms (was 1232 and 1384); largest frame gap 317 and 250 ms (was 1233 and 1400). The yield adds no measurable wall time. The longest slices left are single runs of 160–205 ms, which only stage 3 can split.

Budget: 16 ms. At 33 ms the longest slice was 42–44 ms, above the ticket's ~33 ms target, and the After chain's wall time fell only to 537 ms.

**Not verified**
- The second fixture's first turn: its Before the AI chain took 7.2 s, mostly loading the Asyncify engine. That probe sends before the preload ends; the first fixture's probe waits for it.
- One second-fixture run missed ticket 04's ±25% evaluation band by 0.3 ms (92.8 ms against 92.5); the rerun passed. A single run's evaluation time does not depend on the yield.
- The first chain of turn 1 still has one 37 ms one-run slice: the first run after the engine loads.
- Replays (stat and choices re-rolls) stop at a yield through the replay's own `stop` input. A unit test covers the quiet replay; the three `turnReplay.ts` call sites are checked by reading.
- The dev slice recorder pairs a run with the chain that entered it last. A chain that awaits between its `enter` and the sandbox call could credit another chain's run. Dev numbers only.
- `sandboxPreload.ts`'s preload call runs only in the browser; the E2E gate covers it.

**For you**
- While a Script Landing runs, panel clicks wait and then apply in click order. A send or a move into the past waits only behind clicks already queued. A save and an autosave wait for the landing. A loaded save drops what waits, and a waiting save saves nothing.
- A landing's hold ends at its stop (the play or re-roll signal), not when its run returns, so a stopped re-roll parked in a Script blocks nothing.
- A chain yields before its first run too: on a send, the first run otherwise stayed in the click's long task (37–99 ms).
- The Action List Runner waits out an earlier queued click's item runs before the next one, so no queued click is refused as busy.
- The recorder takes ticket 04's wait split per chain: the prompt hook's `waitCall()` goes to the chain whose host call it sits in.
- `__fmDev.scriptEnginesPreloaded()` resolves once the preload finishes (dev only). The probe awaits it as a player reads the opening.
