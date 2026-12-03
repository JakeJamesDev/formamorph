# 01: Failure Summary

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Clear scope with an in-repo example. The test runner already reads the JUnit report for the timeout rerun, and its tests run real vitest on a temp project.

## What to build

When a test run is red, the last lines of the runner's output say what failed. Today prepare prints the last 40 lines of the gate, and those lines are slow-test notices, so a session cannot see the failed test without opening the log.

- After vitest exits, and after any timeout rerun, the test runner prints a final block: one count line, then one line per failed test with its file, its name and the first line of its message.
- The block is the last thing the runner prints. It lists at most 20 tests and then one line that counts the rest, so the whole block fits in the 40 lines prepare prints.
- A run that exits red with no failed test prints one line that names the cause: an unhandled error, or a run that broke before it reported.
- After a timeout rerun, the block shows the final verdict. A test that went green alone is not listed.
- The slow-test reporter prints at most 10 per-test lines and then one line that counts the rest. Its summary line stays.
- This ticket owns the one reader of a run's per-file and per-test results. Ticket 02 uses it to learn which test files passed, so the reader returns passed files as well as failed tests.

A green run prints nothing new.

## Acceptance criteria

- [x] A red run on a temp project ends with a block that names each failed test and the first line of its message. (`runTests.test.mjs`, "ends a red run with each failed test")
- [x] With more failed tests than the cap, the block lists the cap and one line with the count of the rest, and the block is at most 25 lines. ("lists 20 failed tests and counts the rest")
- [x] A run that is red from an unhandled error, with every test green, ends with one line that says so. ("ends a run that is red from an unhandled error")
- [x] A run whose timeouts went green in the rerun lists no failed test and exits green. ("prints nothing when the timeouts went green alone")
- [x] A run whose rerun stayed red lists only the tests that are still red. ("lists only the tests still red after the rerun")
- [x] With more slow tests than the cap, the slow-test reporter prints the cap and one count line. (`slowTestReporter.test.mjs`, one test per list, Q6)
- [x] The results reader returns the passed test files of a run, proved by a test of its own. (`testResults.test.mjs`, one test per Q9 clause)
- [x] Each new rule is proved by a test that goes red when the rule is removed. (each rule removed once by a mutation script; its test went red)

## Landed

The reader is `readResults` in `scripts/testResults.mjs`. It takes `{ junit, outcome }` for the first run, and for a rerun the same plus its `files`. `runTests` still returns only the exit status, so ticket 02 must pass the results out itself.

Vitest 5 adds a `vitest unhandled errors` suite to the JUnit report. The reader skips it. The rerun filters file names by substring, so a red verdict for a file it ran beside the retried ones also counts.

**Not verified**

- None. The CI run of the new tests happens after the push.

**For you**

- Nothing for a player to judge. The next red test gate in a prepare shows the block as its last lines.
