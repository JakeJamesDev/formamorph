# Spec: Prepare Speed

Status: done
Status note: Closed 2026-12-03. Tickets 01 to 04, last landing 677cc0bc0. Review: three gate defects fixed in 2ae70bf2e; 2 findings deferred to the backlog. Closed red: src/lib/saveTypeSnapshot.test.ts, src/views/GameViewer.stoppedTurnList.test.tsx.
Spec session: prepare-speed — spec

## Problem Statement

Every ticket lands through prepare, and prepare is slow. Measured from the session transcripts, 2026-11-01 to 2026-12-03 (1,007 prepares in 644 ticket sessions):

| Measure | Result |
|---|---|
| Prepare wall time | median 5.9 min, p90 11.7 min, 80 h in total |
| Prepares that exit red or refused | 33% |
| Tickets that need two or more prepares | 39% |
| Test gate, green run | median 302 s |
| Test gate, red run | median 446 s |
| Test gate share of all gate time | 86% |
| Typecheck, lint, build | 13 s, 11 s, 17 s |
| Runs that wait in the queue | one in three, median 5 to 6 min extra |

Three things waste that time.

1. **A red test gate does not say what failed.** Prepare prints the last 40 lines of the gate's output. In 42 of 43 red test-gate prepares those lines were slow-test notices, with no failing test name. The session has to open the log before it can start the fix.
2. **A rerun repeats everything.** After a red prepare the session fixes the cause in about a minute. The next prepare then runs every selected test again, about 300 s, even when the fix touched one test file.
3. **A conflict waits in the queue before it is reported.** Prepare takes its turn in the queue first and rebases second. 20 prepares that stopped on a rebase conflict had waited first, most of them 5 to 15 minutes.

The cause of the long test gate itself is known but not yet actionable. Test time is concentrated: 22 test files (1%) hold 30% of all test time, and the `GameViewer` and `WorldEditor` view tests (182 files) hold 59%. Those tests import most of the app, so a median commit selects 12% of test files but 69% of test time. Why one view test costs 2 to 5 seconds is not confirmed.

## Solution

Three fixes to the landing flow, and one measurement.

1. **The failure comes last.** When a test run is red, the last lines of its output name each failed test and its first error line. Slow-test notices are capped, so they cannot push the failure out of view.
2. **A rerun runs what the fix can change.** The test gate records which test files passed, and on which tree. On the next run in the same worktree, with main unmoved, it runs the files that did not pass plus the files the fix can reach. The output says how many files it skipped and why.
3. **A conflict reports at once.** Prepare checks whether the ticket replays onto main before it joins the queue, and again when main moves while it waits. A conflict stops prepare then, with the same resolve steps as today.
4. **A measurement of view test cost.** One research ticket times where a slow view test spends its seconds. It changes no test. Its result decides whether a later effort is worth it.

## Rulings

Settled with the user on 2026-12-03.

| # | Ruling |
|---|---|
| Q1 | The tests sit at three existing seams: the test runner's printed output, the test selection listing, and the prepare command on temp repositories. No new seam. |
| Q2 | View test cost gets one research ticket in this effort. It measures and reports. It changes no test. |
| Q3 | When main moved between two prepares, the rerun uses the full selection. A narrowed rerun needs the same main commit. |
| Q4 | The model and effort guidance for ticket recommendations is a separate change, outside this spec. |
| Q5 | The Test Sweep rulings stand: the right tests run first and time comes second, and the gate adopts no selection narrowing. A narrowed rerun is not a narrowing of selection. It skips a file only when a recorded pass on the same inputs already covers it. |
| Q6 | Each of the slow-test reporter's two lists, the slow tests and the new tests over budget, has its own cap of 10 and its own count line. Nothing prints after the failure block. (Ticket 01 question) |
| Q7 | A rerun that goes green but cannot write the rerun log is a third cause of a red run with no failed test. Its line names the log. (Ticket 01 question) |
| Q8 | When failed tests come with an unhandled error or a broken run, the count line says so and the failed tests list as usual. (Ticket 01 question) |
| Q9 | The results reader decides what "passed" means, and ticket 02 takes its answer. A file passed only when its suite is in the report with no failure or error and at least one test ran. A timeout rerun's verdict replaces the first for the retried files. A run with an unhandled error, or a broken or interrupted run, has no passed files. (Ticket 01 question) |
| Q10 | The view test measurement holds the gate lock for each run and releases it between files, so no gate starts in the middle of a timed run. (Ticket 04 question) |
| Q11 | The three measured files are `GameViewer.rerollOptions`, `GameViewer.lateLanding` and `WorldEditor.scriptsTab`. A second reroll file would repeat the first. (Ticket 04 question) |
| Q12 | The measurement reports an "other" remainder beside the four shares, and adds one CPU profile run per file to name the code behind the largest share. (Ticket 04 question) |
| Q13 | A run of one vitest project, as in the review gates, neither reads nor writes the record. It is not a complete run. (Ticket 02 question) |
| Q14 | A run that breaks, is interrupted or has an unhandled error still writes a record on a clean tree: the earlier passes the fix could not reach, and no new ones. As a first run it records no passes, so its rerun runs everything. (Ticket 02 question) |
| Q15 | A run on a dirty tree takes the full selection and replaces the record with a dirty mark, so the next run is full too. The tree also counts as dirty when it changed while the tests ran. (Ticket 02 question) |
| Q16 | The record holds a hash of the inputs git does not track: the installed packages' lock file and the root environment files. A different hash means the full selection. The record never holds their content. (Ticket 02 question) |
| Q17 | A timeout rerun that is green but cannot write the rerun log leaves its files with their first, failed verdict in the record. (Ticket 02 question) |
| Q18 | A rerun runs what a full run on the current tree would select, minus the recorded passes the fix cannot reach. It never runs a file outside today's selection. (Ticket 02 question) |
| Q19 | A failed selection listing, a run list too long for one command line, and a recorded tree that git no longer has each take the full selection and print the reason. (Ticket 02 question) |
| Q20 | A never-skip list holds the tests whose inputs no reach rule sees: today the two worker bundle tests, which build entries named through a URL. They run on every rerun that selects them. The list sits beside the always-run list in the same shape, and the test that guards those lists guards it. First-run selection does not change. (Ticket 02 review) |
| Q21 | The hash of untracked inputs (Q16) also covers the package patch files. (Ticket 02 review) |
| Q22 | A narrowed run that exits green without a report for a file it planned to run is red. The gate has a read-only plan option that prints the plan line and the files that would run; it is the listing seam of Q1. (Ticket 02 review) |

## User Stories

1. As a ticket session, I want a red test gate to end with the failed test names, so that I can start the fix without opening the log.
2. As a ticket session, I want each failed test's first error line beside its name, so that I can tell an assertion from a timeout at a glance.
3. As a ticket session, I want a long failure list cut to a fixed number with a count of the rest, so that the list always fits in the lines prepare prints.
4. As a ticket session, I want a run that is red from an unhandled error to say so in the same place, so that a run with no failed test is never a puzzle.
5. As a ticket session, I want slow-test notices capped, so that load noise does not hide the verdict.
6. As a ticket session, I want the failure list after a timeout rerun to show the final verdict, so that a test that went green alone is not listed as failed.
7. As the author, I want a rerun after a one-file fix to take seconds of test time, so that a small mistake costs a small wait.
8. As the author, I want a rerun to always run every test that did not pass before, so that a red test cannot be skipped into a landing.
9. As the author, I want a rerun to run every test the fix can reach, so that a fix that breaks a passing test is caught.
10. As the author, I want the rerun to fall back to the full selection when main moved, so that a recorded pass never stands in for a different base.
11. As the author, I want the rerun to fall back to the full selection when the record is missing, unreadable, or from a dirty tree, so that the fast path is never a guess.
12. As the author, I want a fix that touches a file that runs the full suite today to still run the full suite, so that config changes keep their meaning.
13. As the author, I want the gate output to say how many files a rerun skipped and on which recorded tree, so that a skip is never silent.
14. As the author, I want a narrowed rerun that goes green to land exactly like a full run, so that nothing else in the flow changes.
15. As a session in the queue, I want reruns ahead of me to finish sooner, so that my own wait drops.
16. As a ticket session, I want a rebase conflict reported before I wait in the queue, so that I resolve it during the wait and not after it.
17. As a ticket session, I want a conflict that a landing ahead of me created to be reported when it appears, so that I do not hold my place for a rebase that will stop.
18. As a ticket session, I want the conflict stop to print the same resolve steps as today, so that the workflow doc still applies.
19. As a session in the queue, I want a prepare that will stop on a conflict to leave the queue, so that it does not delay mine.
20. As the author, I want the lock to still cover the final rebase and the landing, so that queued tickets never collide.
21. As the author, I want to know where a slow view test spends its time, so that I can decide on a view test effort from numbers.
22. As the author, I want that measurement to run a few files alone under the gate lock, so that it does not starve other sessions.
23. As a maintainer, I want each rerun rule proved by a test that goes red when the rule is removed, so that the fast path stays honest.
24. As a maintainer, I want the workflow doc to describe the new output lines, so that a session reads them correctly.

## Implementation Decisions

### Failure summary

- The project's test runner owns it. It already writes and parses a JUnit report for the timeout rerun, so it reads the failed cases from the same report.
- After vitest exits, and after any timeout rerun, the runner prints a final block: a count line, then one line per failed test with its file, its name and the first line of its message. The block is the last thing the runner prints.
- The list is capped at a fixed number of tests that fits inside the lines prepare prints, with a line that counts the rest.
- A run that exits red with no failed test prints one line that names the cause it knows: an unhandled error, or a run that broke before it reported.
- The slow-test reporter caps its per-test lines and prints a count for the rest. Its summary line stays.
- The gate runner in the global hooks folder is unchanged. It prints a tail, and the tail now holds the verdict.

### Narrowed rerun

- The test gate script owns it. Prepare and the gate runner pass the same command as today.
- **Record.** After a complete test run in a ticket worktree with a clean tree, the gate writes a record: the base commit it measured against, the tree it tested, and the test files that passed. The record lives in the worktree, ignored by git, so it leaves with the worktree. A timeout rerun that goes green counts as a pass.
- **Rule.** A selected test file is skipped only when all of these hold: a record exists; its base commit equals this run's base; the record shows the file passed; and the change between the recorded tree and the current tree cannot reach the file. Reach uses the same rules as selection today: the module graph, the path triggers, the deleted-file rule and the always-run list.
- **Fallbacks to the full selection:** no record, an unreadable record, a different base (Q3), a dirty tree at record time, or a fix that touches a file whose change runs the full suite today.
- **Merge.** After a narrowed run, the record keeps the earlier passes that the fix could not reach, adds the new passes, and moves to the new tree.
- **Output.** The gate prints one line: how many of the selected files run, how many are skipped, and the recorded tree they passed on. A full-selection fallback prints its reason.
- **Scope.** Ticket worktrees only. The main-checkout gate run has no stable tree to record, so it selects as it does today.
- The always-run tests still run on every rerun. They read files outside the module graph and cost about 30 s of test time.
- Typecheck, lint and the build gate run in full on every prepare. Together they are under a minute.

### Conflict check before the queue

- The prepare command in the global hooks folder owns it.
- Before prepare joins the queue, it checks whether the ticket's commits replay onto the current main without a conflict. The check changes nothing in the worktree.
- While prepare waits, it repeats the check each time main has moved.
- On a conflict, prepare leaves the queue and stops as it does today: the branch is squashed, the rebase stops on the conflicted files, and the output prints the resolve steps. No gate runs, so this needs no lock.
- With no conflict, the flow is unchanged. The lock still covers the final rebase, the gates and the landing.
- The workflow doc gains the new output lines.

### View test cost (research)

- One ticket. It picks three of the heaviest view test files and times, per test, the share spent in module import, the view mount, user events and waits.
- It runs those files alone, under the gate lock, and never the full suite.
- Its result is a short note under the working notes folder: the numbers, the largest cost, and a recommendation to start a view test effort or not. It changes no test and no source.

## Testing Decisions

A good test here checks what a session or a landing can observe: printed lines, the list of files that run, an exit code. It does not check internal helpers.

- **Test runner output.** Runs real vitest on a temp project, as the runner's tests do today. Cases: a red run ends with the failed test names; a long list is capped with a count; an unhandled error prints its one line; a timeout rerun that goes green lists nothing as failed; the slow-test lines are capped.
- **Selection listing.** Given a change, a record and a tree, which test files run. Prior art: the selection tests and the selection replay harness. Cases: one case per clause of the skip rule and one per fallback, each proved by removing the clause and seeing the test go red. One property test: the files that run plus the files skipped equal the full selection, and no file that did not pass is ever skipped.
- **A false green is the failure that matters.** One test plants a fix that breaks a test that passed before, through an import, a path trigger and a deleted file in turn, and requires that test to run.
- **Prepare.** Temp git repositories, as the prepare tests in the global hooks folder do today. Cases: a conflict stops before the queue; a conflict that appears during the wait stops then and frees the place; no conflict leaves the output and the landing unchanged.
- The research ticket ships no test.

## Out of Scope

- Changing which tests a first run selects (Q5).
- Changing, splitting or deleting any view test. The research ticket only measures.
- Adding DOM tests to the review gates. Whether a narrow DOM run before prepare would catch prepare's reds is not known.
- The "main moved" refusals after full gates. The move probe already handles part of them.
- The number of test workers.
- Streaming gate output to the session while prepare runs. The failure summary gives the same information at the point the session can act on it. A session cannot edit the worktree while the gates test it.
- The model and effort guidance for ticket recommendations (Q4).
- The main-checkout gate run.

## Further Notes

**Expected saving.** A narrowed rerun saves about 300 s on each rerun after a red test gate, about a quarter of prepares, and shortens the queue for every session behind it. The conflict check saves the 5 to 15 minute wait on about 20 prepares in two weeks. The failure summary saves a log read on every red test gate.

**How the numbers were made.** A script read every prepare and gate command from the session transcripts: start time, end time, and the output where the session kept it. Per-gate times come from the 112 prepares since 2026-11-30, all of which kept their output. An earlier sample of 155 runs leaned toward failures and gave a 394 s median, which was too high. Test time per file comes from the slow-test timing cache and agrees with the durations in 34 kept gate logs. An independent review checked each number.

**Two repositories.** The failure summary and the narrowed rerun change this repo's scripts. The conflict check changes the prepare command in the global hooks folder, which is its own repository with its own tests. The ticket breakdown must say where each ticket's code lives.

**Findings for triage.** Seen during the tickets and not fixed here.

- First-run selection misses the two worker bundle tests when a ticket changes worker code. They have no import edge, no path trigger and no always-run entry. (Ticket 02)
- The landing mutation list in the global hooks folder stops at an entry whose text is no longer in the landing code, so the entries after it do not run. (Ticket 03)

**Limits of the evidence.**

- 259 prepares have no recorded end and are not in the wall-time numbers.
- The 69% figure is a static estimate from the import graph. It does not prune mocks, so it runs a little high.
- The heaviest test file, `GameViewer.rerollOptions.test.tsx`, takes 265 to 301 s alone, but only 4 of 34 logged runs selected it. Splitting it is not part of this effort.
