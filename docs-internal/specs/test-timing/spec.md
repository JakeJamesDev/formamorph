# Spec: Test Timing

Status: ready-for-agent
Spec session: test-timing — spec
Status note: Rulings Q1 to Q22 settled 2026-12-23, then revised the same day after an adversarial review and a mediator check. Q23 added the same day. Tickets 01 to 13.

A global workflow for every repo we work in. Its code lives in `~/.claude`. The spec and tickets stay in this tracker, as with the Gate Server Lane effort, because `~/.claude` has no tracker.

## Problem Statement

Claude has no sense of elapsed time. A test that takes 20 s and one that takes 20 ms look the same to it. This hides two different problems.

**1. A test that was always too slow.** A test that checks `a × 2 = b / 2` and takes 2 s is wrong on its first run. No history shows that, because its history starts at 2 s. Only an expectation made before the run can catch it.

**2. A test that becomes slow.** The numbers to catch this exist in some repos, but they do not reach the session, and they do not hold still.

**What exists today**

| Repo | Runner | Timing today |
|---|---|---|
| formamorph | Vitest | A reporter with the last 5 runs of each test, a regression check, and a time budget per level for new tests |
| FormamorphServer | Vitest | Vitest's own cache of each file's duration. It is lost on reinstall and has no time per test. |
| StandAndFight | `dotnet test`, for the rules tests and the Godot tests | None kept |
| `~/.claude` hooks | Python unittest | The last run's durations, used only to split the work |

The gate runner also logs each gate's seconds, lock wait and machine, for every repo that has gates.

**Why formamorph's checks are not enough**

- **The budgets are loose.** Each is the 99th percentile of the tests that existed. The median unit test takes 1 ms and its budget is 250 ms, so an arithmetic test that takes 200 ms passes.
- **A green gate hides the warnings.** It prints `PASS 438.5s`, and the slow-test lines go to a log file. Of the 41 slow-test summaries on disk, 24 named a regressed test.
- **The history moves.** A slow test is "usual" again after 3 slow runs.
- **The history gets lost.** It lives in the dependency folder.
- **The new-test check misreads titles.** It looks for the title as written in the file, so a test from an `.each` table never matches. It calls 11,563 of 42,690 existing tests new when it compares them with their own file.

**What the slow tests cost.** In formamorph's history, 745 unit tests (2.7%) take 64% of all unit test time. Many have a good reason, such as a check over every shipped token. Nobody has written the reason down, so a good one and a bad one look the same.

## Solution

One global command takes a test file through four steps.

1. **Expect.** The session names the kind of work the file's tests do. The command prints the expected time and the limit, and records them, before the run starts.
2. **Check.** The command runs that one file alone and compares.
3. **Explain.** Over the limit, it runs the file again, and the fastest run counts. If the file is still over, the session makes it faster or names the work that takes the time.
4. **Stamp.** The time becomes the file's baseline. Later runs are compared with it.

Steps 1 to 3 catch a test that was always too slow. Step 4 catches one that becomes slow. A miss prints in the output the session reads, and stays open until it has a cause.

## Rulings

Settled on 2026-12-23. "Revised" marks a ruling whose wording changed after the review.

| # | Ruling |
|---|---|
| Q1 | Expectations come from measured numbers, never from a free guess. |
| Q2 | Timings live in a hidden, untracked file. No timing goes into a test file as a comment. |
| Q3 | A clean number comes from a file that ran alone. Suite times are kept apart from solo times. |
| Q4 | Files get their solo number when they first run alone, such as when they are written or debugged. |
| Q5, Q11 | **Revised.** Solo times are raw, and the fastest of up to three runs counts. Machine load is recorded only to mark an over-limit result as "not settled". |
| Q6 | Each machine has its own numbers, and two machines are never compared as one history. Timing on server-pc waits for a later version. |
| Q7 | **Revised.** A gate miss is at least 2× and at least 5 s over its baseline, twice in a row. A file or test miss is at least 2× and at least 0.5 s over its solo baseline. |
| Q8 | **Revised.** A baseline drops by itself when a run is faster. Claude may raise it only when the test's diff shows the named work. Any other raise needs the user's yes. |
| Q9 | **Revised.** A file over 10 s alone is flagged on its first solo run. Files that exist on day one are listed and open no miss. |
| Q10 | One timing file per repo and machine, in the repo's shared git folder. |
| Q12 | A miss never fails a gate. It prints, and it stays open until it has a cause. |
| Q13 | Replaced by Q14. |
| Q14 | The workflow is global. It is not written for formamorph alone. |
| Q15 | A test has an expected time when it is written, is checked against it, and is then stamped. |
| Q16, Q19 | **Revised.** Each kind has an expected time and a limit, with an extra allowance for a file's first test. They come from tests checked to be healthy, are replayed over existing tests before use, and then stay fixed. They never follow the average. |
| Q17 | The session names the work, not the time: the kind and, when it is above 1, the amount. An amount must be countable in the test, such as child processes or renders. The command prints it. |
| Q18 | A hook refuses the first run of a new test file outside the command. It acts only when the shell command names that file. This is the one place where the workflow blocks. |
| Q20 | A reason must name work the test does. "Renders 4,000 tokens" is a reason. "It takes 2 s" is not. The first expectation stays in the record beside the corrected one. |
| Q21 | Tests that exist on day one are listed against their kind's limit, worst first, with no hand work. They raise no alarms, and this effort fixes none of them. Every later test is checked, in a new file or an old one. |
| Q22 | Repos join one at a time: formamorph, FormamorphServer, StandAndFight, then the hook tests. |
| Q23 | The work stops for a trial after the command is built and before the hook. The pass marks are set before the trial runs. The user decides from the report: go on, change the design, or stop. |

**Evidence for the revisions**

| Ruling | What the review measured |
|---|---|
| Q5, Q11 | The reporter's load loop read 1.16× while one file took 13.0 s. The same file took 6.1 s at 1.04×. On short runs the loop's first sample is several times too high. |
| Q7 | Of 158 logged regressions, 7 are 5 s or more over usual. All 158 are over 0.5 s. |
| Q8 | Under the old wording, a comment edit freed the baseline. |
| Q9 | The old list of 110 files came from suite times. In 15 files run alone, slower tests took a median 0.65 of their suite time. |
| Q16, Q19 | The first test of a component file took 376 ms and the next ones 4 and 5 ms. A price from a minimal test flags 48.5% of component tests. No single multiple fits two kinds. |

## User Stories

**Expect and check**

1. As a session, I want to state what a new test does before it runs, so that the result cannot shape my estimate.
2. As a session, I want the expected time and the limit worked out for me, so that my poor sense of time does not matter.
3. As a session, I want one line to cover a whole file of the same kind, so that an expectation costs little to write.
4. As a session, I want to give one test in a file its own expectation, so that a heavy test does not hide behind light ones.
5. As a session, I want a new test in an old file checked too, so that a slow case added to an old file does not slip through.
6. As a session, I want an allowance for a file's first test, so that warm-up cost does not look like a slow test.
7. As a session, I want a slow result repeated before it counts, so that a busy moment or a cold cache does not open a miss.
8. As a session, I want "not settled" when the machine is too busy to tell, so that I do not hunt for a bug that is not there.
9. As a session, I want a red run to give no time verdict, so that I can write the failing test first.
10. As a session, I want a miss to show test time, setup time and startup time apart, so that I start in the right place.
11. As the user, I want a simple check that takes 2 s flagged on its first green run, so that it never becomes normal.
12. As the user, I want the kind, the amount and the limit printed beside the result, so that I can see an inflated estimate.
13. As the user, I want a corrected expectation to name the work behind it, so that a reason can be checked against the test.
14. As the user, I want the first expectation kept, so that I can see how often Claude's estimates are wrong.
15. As the user, I want the corrections listed by kind, so that I can change a limit that is wrong and not each test.

**Stamp and watch**

16. As a session, I want the baseline set by the same command, so that stamping needs no extra step.
17. As a session, I want slow tests named under a gate's `PASS` line, so that a green run does not hide them.
18. As a session, I want a gate to name new tests that never had a solo check, so that skipping the command shows.
19. As a session, I want a slow file in a suite named as one to time alone, so that suite load never opens a miss by itself.
20. As a session, I want a normal run to print one line at most, so that a miss stands out.
21. As a session, I want typecheck and the build gate compared with their own past, so that a slow gate is noticed.
22. As a session, I want one slow gate run to open nothing, so that a busy moment costs no work.
23. As a session, I want lock wait reported apart from gate time, so that a queue never looks like a slow gate.
24. As the user, I want a baseline that never rises by itself, so that a slow drift is caught.
25. As the user, I want each raise to carry a date and a cause, so that I can check that it does not hide a bug.
26. As the user, I want Claude to ask me before it raises a baseline without new work in the test, so that the easy excuse is not free.

**Causes**

27. As a session, I want to close a miss with the same command, so that naming a cause costs little.
28. As a session, I want open misses from earlier sessions counted in the output, so that a miss does not vanish with the session that saw it.
29. As the user, I want a miss outside the current task reported to me and not fixed on the spot, so that the task stays in scope.
30. As the user, I want the existing tests listed by how far they are over their limit, so that I can choose what to fix.

**Every repo**

31. As the user, I want one command in all my repos, so that a slow Godot test and a slow Vitest test are handled the same way.
32. As the user, I want a repo to join with a run command and a parser, so that the rules are written once.
33. As the user, I want a repo that has not joined to work as it does today, so that nothing breaks there.
34. As a contributor or CI, I want formamorph's tests to run without the user's private hooks, so that the public repo stands alone.
35. As the user, I want no timing data in tracked files, so that parallel sessions get no conflicts.
36. As a session, I want my result printed by my own command, so that a parallel session never takes it.
37. As the user, I want the history to survive a dependency install, so that the baselines last.

## Implementation Decisions

**The command**

- It takes a test file, its kind, and an amount when that is above 1. It can name single tests with their own kind, amount and reason.
- It prints the expected time and the limit before it starts the runner. It then runs the file and reads each test's time, the file's total and the wall time.
- Under the limit, it stamps the baseline and prints one line.
- Over the limit, it runs the file up to two more times and takes the fastest run. Load and a cold cache only add time, so a run under the limit passes on any machine.
- Still over on a busy machine, the result is "not settled". Nothing is stamped, and the file stays on the unchecked list. Otherwise a miss opens.
- A red run gives no time verdict. The expectation is kept for the first green run.
- A miss shows three parts: tests, setup (the file total minus its tests) and startup.
- It also lists open misses, closes one with a cause, raises a baseline, and lists existing tests and past corrections.
- A file that has an expectation needs no kind on later runs.

**Kinds and starting limits.** Replayed over formamorph's history of 42,690 tests:

| Kind | Later tests | First test in a file | Tests over | Files over |
|---|---|---|---|---|
| Pure logic | 50 ms | 100 ms | 665 (2.4%) | 232 of 1,043 |
| Script or child process | 250 ms | 250 ms | 80 (5.3%) | 20 of 58 |
| Source scan | 500 ms | 500 ms | 35 (5.2%) | 5 of 25 |
| Component | 300 ms | 700 ms | 966 (9.4%) | 178 of 835 |
| Full screen | 1,500 ms | 2,500 ms | 228 (8.1%) | 83 of 274 |

- These use suite times, which are higher than solo times. A solo sample checks the limits before they turn on.
- About 76 of the 427 test files added in the last 30 days would be over. That is an estimate from a sample of 15 files.
- An amount multiplies the limit. For pure logic no amount is accepted; a heavy test there needs a reason.
- A real wait is stated in milliseconds and added to the limit. A test that could use a controlled clock has no reason to wait.
- Each repo has its own limits. A repo that joins sets them from its own replay.
- A limit changes only with the user's yes. The list of corrections by kind is the evidence for it.
- Startup time is printed from the start. It has no limit until the solo sample gives one.

**Finding new tests**

- A test is new when its name is not in the record. The first day's record holds every test that exists then.
- Formamorph's own new-test check moves to recorded names too, for the reason in the Problem Statement. There, a test is new when its file changed since the merge base with main and it has fewer than 5 recorded runs. An unchanged file never holds a new test, so a lost or partial history does not make old tests new. With no history at all, such as in CI, no test is new.
- A new test in an old file uses the file's expectation, or the kind of its folder when the file has none.

**Runners.** A repo joins with a run command and a parser for one file.

| Runner | One file alone | Note |
|---|---|---|
| Vitest | One file, no name filter | One timing reporter in `~/.claude`, passed on the command line, serves both repos. No repo needs its own. |
| `dotnet test` | One test class, by filter, with a results file | "Solo" means every test of the class ran and nothing else. One parser covers the rules tests and the Godot tests. |
| Python unittest | One module, on one worker, in verbose mode | Without verbose mode, tests under 1 ms are not listed. |

**The hook**

- It refuses a shell command that names a new test file and does not go through the timing command, while that file has no expectation. It names the command to run.
- A folder run, a full suite and a gate pass. The gate then lists the new tests that have no solo check.
- "New" means new against the main branch, in a repo that has joined.
- After the first check, any command may run the file.

**The record**

- One untracked JSON file per repo and machine, in the shared git folder, which all worktrees use.
- An entry per file holds the first and current expectation, the solo baseline, the latest solo run, the open miss, and the raises with date, old value, new value and cause.
- A write merges into the file on disk and replaces it in one step, because two sessions can write at the same moment.
- An unreadable record never fails a test run.

**Watching for slowdowns**

- Every solo run through the command is compared with the file's baseline, by Q7.
- A suite run never opens a miss. It names the files to time alone, and the solo run decides. Suite times are compared with a suite reference that holds still, the median of the file's first 5 green suite runs.
- The gate runner prints the slow-test and new-test lines under `PASS`. Each line stands alone, without an indent. New tests over budget come first, then tests slower than usual, then tests slow from load. At most 10 lines show, then a count of the rest. A test that fits two groups gets only the first line. When a gate runs a test again after a timeout, only the last run of that test counts for these lines.
- A gate with a fixed scope is compared with its own past green runs on the same machine. In formamorph those are typecheck and the build gate, and the repo's gate config marks them. With "twice in a row", the logged main-PC runs since 2026-12-15 give 5 misses in 475 typechecks and 2 in 276 build gates.
- A gate that selects its tests is never compared by its total. The same rule flags 34% of those runs.

**Causes**

- They are: expectation (the test does more than was named), machine (load or lock), and code (a slow test or a product bug).
- A machine cause needs a later run that meets the number.
- To raise a baseline, the session names the new work. The command shows the test file's diff since the stamp beside it. With no diff, it refuses without a flag that records the user's yes.

**The written rule.** The global test rules and the test bar gain the four steps in a few lines. The test bar's text on level budgets points to the command instead.

**Build order** (tickets in brackets)

1. **Gate output.** Print the hidden lines under `PASS`, and fix the new-test check. It depends on nothing else. [01, 02]
2. **The command,** with the Vitest parser, for formamorph and FormamorphServer. A solo sample checks the limits, sets the startup limit, and sets the CPU use that means "not settled". The review's small sample suggests about 60%. [03, 04, 05]
3. **The trial** (Q23). Nothing below starts before the user decides on its report. [06, 07]
4. **The hook and the written rule.** [08]
5. **Watching for slowdowns,** gates included. [09, 10]
6. **.NET, then the hook tests.** [11, 12]
7. **The list of existing tests,** worst first. [13]

**The trial**

It runs in formamorph on 87 test files that cover all five kinds and hold both healthy and slow files. The numbers are suite times from the history.

| Group | Files | Kinds | Test time | Files over a starting limit |
|---|---|---|---|---|
| Inventory and items: every test file with "inventory" or "item" in its path | 70 | 44 pure logic, 16 component, 10 full screen | 117 s | 14 |
| The tests directly in `scripts` | 17 | 12 script, 5 source scan | 168 s | 15 |

The solo sample of step 2 takes no file from these groups or from the check group below.

1. **Two passes.** Every file goes through the command twice, and the verdicts are compared.
2. **Planted slow tests.** Temporary copies get a known fault, and are never committed: a 2 s delay in an arithmetic test, a 2 s once-per-file setup, and a slow case added to an old file.
3. **Every flag is investigated.** Each flagged file ends as "could be faster, with the cause", "slow for a named reason", or "nothing to learn". The trial lists the fixes and makes none.
4. **Real use.** The next three tickets that add tests use the command. For each new file, the report shows the expectation written before the run beside the result. Existing files cannot test this step.

| Question | Pass mark | If it fails |
|---|---|---|
| Are the planted slow tests caught? | All of them | Fix the command first |
| Do the two passes agree? | At least 95% of files | Change how time is measured |
| Are the flags useful? | At least half are not "nothing to learn" | Change the limits of the kinds that fail |
| Is it worth the wait? | The user decides from the measured time | Keep step 1 and stop |

- One pass should take about 10 minutes. That is an estimate from the recorded times and a few seconds of startup for each file. The session asks for the go-ahead before it runs.
- **The check group.** Limits changed after the trial are checked on files the trial did not use: the "trait" tests (67 files), the prompt harness tests (39 files), and the source scan tests outside `scripts`.
- FormamorphServer's suite then shows that the command and the method carry over to another repo. It has its own limits, so it does not prove formamorph's.

## Testing Decisions

A good test here gives the code recorded runs and checks what it prints and stores. It never waits for real time to pass, except where a proof below needs a slow test.

**Seams**

1. **The command, with a stand-in runner.** This is the main seam and the only new one. The stand-in returns recorded results, so every rule is tested here.
2. **Each parser, with one small real run** of its test runner.
3. **The gate runner's command and the hook's input and output.** Both have tests of this kind today.

**Required proofs**

- An arithmetic test with a 2 s delay is flagged on its first green run, for each runner. It is flagged in a new file and in an old one.
- An arithmetic test behind a 2 s once-per-file setup is flagged as setup time.
- A run that is slow once and fast on the repeat opens no miss.
- A file that stays over on a busy machine is "not settled" and is not stamped.
- A slow drift over many runs opens a miss. The same runs pass formamorph's present 5-run check.
- An existing `.each` test is not called new.
- The hook refuses the first direct run of a new file, and lets a folder run, a gate and the timing command pass.
- Two sessions that write at the same moment both keep their entries.
- The limits are replayed before they turn on, and the ticket reports what they flag.
- Formamorph's suite runs green with no `~/.claude` folder.
- Each guard is shown to fail when its bug returns, per the test bar.

## Out of Scope

**Deferred to a later version**

- Timing on server-pc. Today only formamorph's test gate sends a note back, and a note over 16 KB is dropped whole.
- An estimate for a gate that selects its tests.
- A list of files that are much slower in a suite than alone.
- A timed first set of the slowest files.

**Not planned**

- Estimates for tickets, specs or any coding effort. The method would be the same, but no measured data exists yet.
- Fixing the tests that are slow today. This effort lists them.
- Failing a gate on time.
- Playwright tests, prompt probes and GPU runs.
- Repos we do not work in now.
- A general timer for every shell command.

## Further Notes

- **Not checked yet:** solo times for the Godot tests, a startup limit, and the CPU use that means "not settled". Build steps 2 and 6 measure them.
- **What a session can still get around:** a dearer kind or a gate-first run. The command prints the kind and limit, and the gate lists unchecked tests, so both show. Neither is blocked.
- **History of this spec:** the first draft covered only formamorph and only tests that become slow. The user widened both. The second draft used result files, minimal reference tests and load correction, and the review showed that all three fail on real runs.
