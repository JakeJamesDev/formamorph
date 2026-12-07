# 09: Fix The Sortable Tree Race

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: A concurrency bug with no reproduction yet. The fix must not touch the drag context's modifiers.

## What to build

Fix the race at its cause, so that a red test always means a real fault (Q21). `src/managers/SortableTree.test.tsx` failed in two red prepares with no edit. Read the failure text in a red run before starting; the spec session has the two session ids.

- Reproduce first. Run the file alone and under load, and read runtime state at the failing point before reasoning from the source.
- Say where the race is: in the test, in the test harness, or in the product code. A product race is fixed in the product.
- The fix adds no retry, raises no timeout, removes no assertion, and does not shape the test so the trigger cannot fire.
- Prove the fix: put the race back and see the test go red, then run the fixed file repeatedly under load.
- If the race cannot be reproduced after two attempts, stop and send what was tried to the spec session.
- When the fix changes behavior a player can see, write a changelog fragment.

## Acceptance criteria

- [x] The `## Landed` section names the cause in one sentence and where it was (test, harness or product). See Cause: in the test.
- [x] The file went red at least once in a stated number of runs before the fix, with the command and the load used. `git show 73e4cac48^:src/managers/SortableTree.test.tsx` saved as a sibling test file, run alone with the reproduction's `-t` filter: red 3 of 3 (Q39).
- [x] With the race put back on the fixed tree, the test goes red. Pre-fix copy red 3 of 3 (above). The file-level guard removed: "selects the clicked row" red 3 of 3 alone, 3 of 3 in the full `src/managers` run.
- [x] The fixed file passes 50 runs in a row under the same load, and the run count is stated. 50 of 50 under the reproduction, 381 s.
- [x] The diff adds no retry, no longer timeout and no weaker assertion. No `expect` changes; three describe-level guards become one file-level guard; one new `describe`.

## Landed

**Cause:** in the test. dnd-kit's `PointerSensor` swallows clicks on the shared jsdom document until 50 ms after a drop, and the next test's click came sooner.

- `73e4cac48` (Translation Corrections ticket 12, 2026-12-05 19:00 UTC) fixed it first, with `letDropClickGuardEnd` ([dropClickGuard.ts](../../../../src/test/dropClickGuard.ts)) as an `afterEach` in each drag group.
- This ticket makes that guard one file-level `afterEach` (Q-c), so a new drag group cannot forget it. The drags share no helper, so every test waits 50 ms.

**Recorded reds are older than the fix.** Both failed "group guides > fills a selected nested row" at `toHaveAttribute("data-editor-row-selected")`, in full gate runs: 2026-12-04 15:28 UTC (session `3719b0f9`) and 2026-12-05 05:52 UTC (session `ee2de5f7`).

**Reproduction** (Q39): test order inside one vitest run, not load. It skips the first drag test, so the second drop's stopper is the only one and stays live. It shows the mechanism; it is not the original gate run.

```
npx vitest run src/managers/SortableTree.test.tsx --project dom -t "^(?!.*leaves the rows alone)"
```

- Pre-fix copy: red 3 of 3 ("fills a selected nested row" and "fills a selected top-level row").
- Current file: green 50 of 50 (381 s).

**Permanent case** (Q41): "a click in the test after a drop". Its first test ends a drag on a row; the second clicks a row and expects it selected. Before, a reverted fix stayed green in a normal file run.

- File-level guard removed: red 3 of 3 run alone, and red 3 of 3 in one vitest run of all 124 `src/managers` files (44 s each).
- One earlier full-directory run (83 s, a busier machine) passed with the guard removed, from the case's earlier shape. Under that load the next click can come more than 50 ms after the drop (Q-d).
- Cost: the file runs in 5.5 to 5.8 s, against 4.2 s with the describe-level guards. The new case's tests take 0.23 s; the file-level waits add about 1.4 s.

**Not verified**

- Nothing.

**For you**

- Nothing to check by hand. No player-visible change, so no changelog fragment.
