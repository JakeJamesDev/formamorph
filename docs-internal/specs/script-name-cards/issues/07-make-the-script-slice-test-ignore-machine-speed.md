# 07: Make the Script Slice Test Ignore Machine Speed

Status: ready-for-human
Source: close review 2026-12-31: the full test run failed once in `src/lib/statCodeTurn.slices.test.ts`, a file that this effort did not change
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: low
Model rationale: No named risk. The cause is proved, and the change stays in one test file.
Spec: none. The fault comes from the `script-landing-freeze` effort: its ticket 03 wrote the test, and its ticket 05 added the break between runs.

## What to build

The test "records an After the AI chain on its own timing, a slice per uninterrupted stretch" passes on a machine of any speed.

The test runs two scripts and expects both in one slice. But a Script Chain yields between two runs once the slice has used its budget of 16 ms (`CHAIN_BUDGET_MS`, `src/lib/scriptChainPace.ts`). The test reads the real clock. When the first script takes 16 ms or more, the chain yields, and the second script gets its own slice. The test then fails with "expected 1 to be 2".

The app does the right thing here. Only the test is wrong.

Proved on 2026-12-31 with a throwaway test. A clock that jumps past the budget at each look gave the same failure. A clock that stands still passed.

- Give the test its own clock through the turn's `pace`: `browserPace(now)` takes one.
- Test both sides of the budget. Within it, the two runs share a slice. Past it, each run gets its own slice.
- Do not raise the budget, and do not loosen the check.

## Acceptance criteria

- [x] With a clock that stands still, the last slice holds 2 runs. Verified: stands still (`() => 0`): "records two runs within the budget in one slice".
- [x] With a clock that passes the budget between the runs, the last slice holds 1 run and the chain still records 2 runs. Verified: "gives each run its own slice once the budget has passed".
- [x] No check in that test case depends on the real clock. Verified: both cases read the test's own clock through `browserPace(now)`.
- [x] Each case fails when the break between runs is broken: one that always yields fails the first, and one that never yields fails the second. Verified: `due: () => true` failed the first only (1 vs 2). `due: () => false` failed the second only (2 vs 1).
- [x] The other two cases of the file are read for the same fault. "keeps a prompting run's wait" expects an evaluation time under 300 ms on the real clock. Fix it, or note why it holds. Verified: the third case now controls `performance.now`, so it expects a wait of exactly 600 and an evaluation time of 0. It failed (600 vs 0) with the wait left in `evalMs`. The first case needs only `evalMs > 0`, which holds at any speed.

## Landed

The diff is under 100 lines and the effort is low, so an own read replaced the two review agents. The mutation check did not run: no source line changed.

**Not verified**: none.

**For you**: none.
