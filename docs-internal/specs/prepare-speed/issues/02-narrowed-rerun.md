# 02: Narrowed Rerun

Status: ready-for-agent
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

- [ ] After a complete run on a clean ticket worktree, the record names the base, the tree and the passed files, and git status does not show it.
- [ ] A rerun after a fix to one test file runs that file, the always-run tests and every file that did not pass, and nothing else.
- [ ] A fix to a source file puts every test file that imports it back in the run, directly or through other modules.
- [ ] A fix that matches a path trigger puts that trigger's tests back in the run.
- [ ] A fix that deletes a file puts the tests of its importers back in the run.
- [ ] A file that failed, or that the record does not list, is never skipped.
- [ ] Each fallback runs the full selection and prints its reason: no record, unreadable record, different base, dirty tree at record time, a full-suite file in the fix.
- [ ] After a narrowed green run, a second rerun with no change skips every file except the always-run tests.
- [ ] The files that run plus the files skipped equal the full selection, proved over generated cases.
- [ ] A run in the main checkout writes no record and skips nothing.
- [ ] Each clause of the skip rule is proved by a test that goes red when the clause is removed.
- [ ] The gate prints the count of files run and skipped and the recorded tree.
