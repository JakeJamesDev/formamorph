# 08: Fix The Save Failure Write-Order Race

Status: ready-for-human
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

- [x] The `## Landed` section names the cause in one sentence and where it was (test, harness or product). See Landed: product.
- [x] The file went red at least once in a stated number of runs before the fix, with the command and the load used. Gate load (`npx vitest run src/contexts`, 74 files, maxWorkers 50%): 0 red in 3 runs. Delayed marker reply (Q39, 300 ms, scratch copy of the file): red 1 of 1, the red runs' exact message, `supporterCopy` undefined at save.
- [x] With the race put back on the fixed tree, the test goes red. Base's `GameDataContext.tsx` under the new test: the new case red with the red runs' message. A double-read mutant: red on the one-read count.
- [x] The fixed file passes 50 runs in a row under the same load, and the run count is stated. 50 of 50 green, `npx vitest run src/contexts`, 895 s. The permanent case carries the delayed reply in every run.
- [x] The diff adds no retry, no longer timeout and no weaker assertion. The diff adds one test case and no other test change.

## Landed

Cause (product, `src/contexts/GameDataContext.tsx`): a world save read the Supporter Copy marker from render state, which stays undefined until the async marker read lands, and `planOwnedWriteBack` drops every write to an unmarked owned item when the marker is undefined. A save made before the read landed stored the world and skipped the library write-back. The save now awaits the load's in-flight read for the world id it started with, or reads the marker itself (Q47). The new case `writes the library item on a save made before the Supporter Copy marker read answers` holds the reply until the save is asked; it adds about 15 ms.

Changelog: fragment written, Minor / Fixed / 👤 / World Editor. The bug came in with 2c791436f (Wire Supporter Copy Library Entries), an ancestor of v3.9.0.

**Not verified**
- The fallback read for a save whose world id differs from the in-flight read has no test. The window lies between one commit's layout and passive effects, and no harness path reaches it without test-only code.
- A failed marker read giving a plain world has no test, the same as before this ticket.

**For you**
- Optional check: in a world that uses your own library dictionary, edit it and save right away; the Library copy now shows the edit.
