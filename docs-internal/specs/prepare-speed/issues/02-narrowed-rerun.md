# 02: Narrowed Rerun

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It changes which tests the gate runs. A wrong skip lands a red test as green, and no gate shows that miss.

## What to build

After a red prepare, the next test gate in the same worktree runs only what the fix can change. Today it runs every selected test again, about 300 s, even after a one-file fix. Rulings Q3 and Q5 in the spec bound this ticket.

**Record.** After a complete test run in a ticket worktree with a clean tree, the test gate writes a record: the base commit it measured against, the tree it tested, and the test files that passed. Use ticket 01's results reader, `readResults`, for the passed files (ruling Q9). The test runner returns only an exit status today, so this ticket also makes it hand the run's results to the gate. The record is a file in the worktree that git ignores. A timeout rerun that goes green counts as a pass. A run in the main checkout writes no record.

**Skip rule.** A selected test file is skipped only when all of these hold:

- a readable record exists;
- the record's base commit equals this run's base;
- the record shows the file passed;
- the change between the recorded tree and the current tree cannot reach the file.

Reach uses the rules selection uses today: the module graph, the path triggers, the deleted-file rule and the always-run list. The always-run tests run on every rerun.

**Fallbacks.** The gate runs the full selection, and prints the reason, when there is no record, the record is unreadable, the base differs, the tree was dirty when the record was made, or the fix touches a file whose change runs the full suite today.

**Merge.** After a narrowed run the record keeps the earlier passes the fix could not reach, adds the new passes, and moves to the new tree.

**Output.** One line before the run: how many of the selected files run, how many are skipped, and the recorded tree they passed on.

The gate command and the gate list do not change. The spec session adds the new output line to the workflow doc after the landing.

## Acceptance criteria

- [x] After a complete run on a clean ticket worktree, the record names the base, the tree and the passed files, and git status does not show it. Verified: "runs the full selection first, and records". In the real worktree: 31 of 31 passed files recorded, git status empty.
- [x] A rerun after a fix to one test file runs that file, the always-run tests and every file that did not pass, and nothing else. Verified: "runs only the failed, always-run and never-skipped tests after a one-file fix". Q20 adds the two never-skipped tests.
- [x] A fix to a source file puts every test file that imports it back in the run, directly or through other modules. Verified: "runs every test that imports a fixed source file, directly or through another module".
- [x] A fix that matches a path trigger puts that trigger's tests back in the run. Verified: "runs the tests of a path trigger that the fix matches".
- [x] A fix that deletes a file puts the tests of its importers back in the run. Verified: "runs the tests of the importers of a file the fix deletes".
- [x] A file that failed, or that the record does not list, is never skipped. Verified: "runs a file the record does not list"; the failed file is in each expected list.
- [x] Each fallback runs the full selection and prints its reason: no record, unreadable record, different base, dirty tree at record time, a full-suite file in the fix. Verified: ten "runs the full selection and says why when" cases, the base case, and two `planRun` cases. Q15, Q16, Q19 and Q21 add reasons.
- [x] After a narrowed green run, a second rerun with no change skips every file except the always-run tests. Verified: "merges a green rerun into the record, then skips all but the always-run and never-skipped tests".
- [x] The files that run plus the files skipped equal the full selection, proved over generated cases. Verified: the `splitSelection` test, 500 seeded cases.
- [x] A run in the main checkout writes no record and skips nothing. Verified: "writes no record and skips nothing in the main checkout", and the ticket-branch case.
- [x] Each clause of the skip rule is proved by a test that goes red when the clause is removed. Verified: 39 mutants, each with one clause or rule removed. Each turns a test red.
- [x] The gate prints the count of files run and skipped and the recorded tree. Verified: the one-file-fix case checks the whole line.

Quoted names are tests in `scripts/narrowedRerun.test.mjs`.

## Landed

The record is `.test-record.json` at the worktree root. The rule lives in `scripts/narrowedRerun.mjs`. `scripts/rerunListing.mjs` asks vitest, in one process, for the full selection and for what the fix reaches. `runTests` now returns `{ status, results }`.

The gate prints one of these lines before the tests:

- `Narrowed rerun: 24 of 31 selected test files run; 7 skipped, passed on tree 5cbd8761e04f.`
- `Full selection: <reason>.`

A narrowed run that is green but never reports a planned file ends with `Red: planned test files that never ran:` and the names.

`node scripts/affectedTests.mjs <base> --plan` prints the line and the files, and runs nothing.

Measured on this ticket's own worktree: the full gate took 55.5 s, and a rerun with no change took 22.4 s. The listing adds 8 to 10 s to a narrowed rerun.

**Not verified**

- A record that cannot be written. The gate prints the error and goes on. No test covers it.
- A narrowed rerun inside prepare after a red prepare. The gate command is the same, and it ran here by hand.
- `related --run` also runs a test file that imports a planned one. No test file does that today.

**For you**

- Nothing for a player to judge. After the next red test gate, read the `Narrowed rerun:` line in the gate log.
