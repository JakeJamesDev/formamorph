# 08: Fix The Save Failure Write-Order Race

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: A concurrency bug with no reproduction yet, in the save path, where a wrong fix hides from the gates.

## What to build

Fix the race at its cause, so that a red test always means a real fault (Q21). `src/contexts/GameDataContext.saveFailure.test.tsx` failed in two red prepares with no edit, on the order of writes. Read the failure text in a red run before starting; the spec session has the two session ids.

- Reproduce first. Run the file alone and under load, and read runtime state at the failing point before reasoning from the source.
- Say where the race is: in the test, in the test harness, or in the product code. A product race is fixed in the product.
- The fix adds no retry, raises no timeout, removes no assertion, and does not shape the test so the trigger cannot fire.
- Prove the fix: put the race back and see the test go red, then run the fixed file repeatedly under load.
- If the race cannot be reproduced after two attempts, stop and send what was tried to the spec session.
- When the fix changes behavior a player can see, write a changelog fragment.

## Acceptance criteria

- [ ] The `## Landed` section names the cause in one sentence and where it was (test, harness or product).
- [ ] The file went red at least once in a stated number of runs before the fix, with the command and the load used.
- [ ] With the race put back on the fixed tree, the test goes red.
- [ ] The fixed file passes 50 runs in a row under the same load, and the run count is stated.
- [ ] The diff adds no retry, no longer timeout and no weaker assertion.
