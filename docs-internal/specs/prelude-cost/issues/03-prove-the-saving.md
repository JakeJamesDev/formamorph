# 03: Prove the Saving

Status: ready-for-human
Blocked by: 01, 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Measurement only; the perf fixture and the cost test exist.

**What to build:** Show that the fixes meet the spec's done bar (Q2, Q4): the in-process cost test passes with margin, and a real run in the app's Worker got faster.

- [x] The prelude cost test runs at or under 1.3× locally, as the median of 3 runs; the ticket records each run's ratio and duration. Median 1.12× (table below).
- [x] The `script-landing-big` perf fixture reports per-run Worker times at the spec's base commit and after; the ticket records both. Two runs each, back to back (tables below).
- [x] The test's 1.5× limit is unchanged. `git diff 886d95410 -- src/lib/statCodeExecutor.preludeCost.test.ts` holds no `1.5` line.

For you: after you push, check that CI's test job passes on its next 3 runs.

## Landed

No code changed. This ticket holds measurements only. No changelog fragment, because nothing changes for players. Review: my own read, because the diff is one ticket file under 100 lines and the effort is medium.

### Prelude cost test (HEAD c3e0bd927, `npx vitest run src/lib/statCodeExecutor.preludeCost.test.ts`)

Each run prints the fastest of 11 runs per world, so the ratio comes from the printed times (rounded to 0.1 ms).

| Run | Empty world | Large world | Ratio | Vitest duration |
|---|---|---|---|---|
| 1 | 3.4 ms | 3.8 ms | 1.12× | 3.04 s |
| 2 | 3.4 ms | 3.9 ms | 1.15× | 2.15 s |
| 3 | 3.4 ms | 3.8 ms | 1.12× | 2.15 s |

Median 1.12×. The spec's profile estimated 1.19×.

### Worker path, `script-landing-big` fixture

Base is `886d95410`, extracted with `git archive` into a folder under `.claude/worktrees/` with a `node_modules` junction to the main checkout. Head is `c3e0bd927`. The fixture ran in this order on one machine, one run at a time: base, head, base, head (`E2E_PERF=1`, `--project=desktop`, own ports). Both folders are removed. The fixture's "before" and "after" are the Script timings, so the tables call the commits base and head.

What each number covers:

- `evalMs` is the QuickJS `evalCode` call in the Worker only (`sandboxRunner.ts`, `evalStart` to `finish`). It excludes the host's build of the shipped values and the postMessage clone, which is where this spec's saving is. It cannot show the saving.
- The fixture records no per-run time from the host's start of the run to the result. It records per Timing chain `wallMs` and the turn time. The chain wall time covers the host build, the clone, the evaluation and the waits for the player.

Turn 2 (the steady state), chain wall time in ms, Before Timing / After Timing, and the whole turn:

| Run | Before chain | After chain | Turn |
|---|---|---|---|
| base 1 | 609 | 374 | 4815 |
| head 1 | 861 | 629 | 5729 |
| base 2 | 885 | 472 | 5534 |
| head 2 | 834 | 558 | 5545 |

Turn 1 (loads both engines), same order:

| Run | Before chain | After chain | Turn |
|---|---|---|---|
| base 1 | 6806 | 359 | 11861 |
| head 1 | 8537 | 467 | 13825 |
| base 2 | 7294 | 416 | 12335 |
| head 2 | 8357 | 460 | 13393 |

Per-run `evalMs`, turn 2, the 6 Before runs then the 8 After runs (ms):

| Run | Before Timing | After Timing |
|---|---|---|
| base 1 | 177 134 41 24 24 18 | 54 35 22 17 10 9 9 8 |
| head 1 | 237 181 52 29 25 21 | 72 49 32 28 14 11 13 13 |
| base 2 | 232 179 54 30 28 19 | 73 50 33 24 11 11 12 10 |
| head 2 | 245 194 50 30 28 18 | 79 45 29 24 13 12 12 11 |

Load drifted over the session. The 15 During AI Output runs have the same program and the same code at both commits, and their `evalMs` rose from 46–48 ms (base 1) to 52–67 ms (head 1, base 2, head 2). Four earlier head runs on the same fixture, before the base ran, gave turn 2 chain walls of 638 / 478, 608 / 374, 852 / 636 and 838 / 423 ms. The spread between runs of identical code is as large as any difference between the commits.

Result: the fixture shows no measurable Worker-path gain. It also shows no loss. The in-process test is the only measure that moved (1.35× in the spec's profile, 1.12× now). Possible reasons, not checked: the fixture's few huge Scripts may not take owner-only reach, and its run times may be dominated by QuickJS evaluation (7–440 ms per run) while the saving is about 1 ms per run.

### Not verified

- A Worker-path speed-up. The fixture cannot show it at this noise level, and the saving is smaller than the run-to-run spread.
- Whether the fixture's Scripts take the owner-only reach. I did not inspect them.

### For you

- After you push, check that CI's test job passes on its next 3 runs.
