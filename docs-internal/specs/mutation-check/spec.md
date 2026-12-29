# Spec: Mutation Check

Status: ready-for-agent
Spec session: mutation-check — spec

## Problem Statement

Agents write nearly all our tests. We check that tests are fast, but nothing checks that they catch bugs. The test bar asks an agent to put one bug back, and the agent picks the bug, so it grades its own work.

Measured on 2026-12-28 and 2026-12-29:

- Ten new modules, checked with every fault: tests caught 776 of 929 (84%).
- Eight past commits, checked on their changed lines only: tests caught 1,334 of 1,812 (74%). At least one fault got through on 264 of 641 lines.

## Solution

Each ticket gets one report-only run that breaks its changed lines on purpose, one fault per line, and runs the tests. A fault that no test catches is a **finding**. The agent answers each finding with a test or with one of four reasons. The ticket waits for the check, but no finding blocks its landing. A local log keeps the totals, so we can see whether tests get better.

The test bar does not change in this effort.

## Rulings

| # | Ruling |
|---|---|
| Q1 | The agent answers every finding: it adds or fixes a test, or gives a reason. Nothing blocks the landing. |
| Q2 | The check starts after the first green gates and runs beside the review. New tests join the review's fold-in. |
| Q3 | It checks logic in all changed source files. In `.tsx` it skips text, class names and markup. (Narrowed by Q9.) |
| Q4 | Each run adds one line to a local log. |
| Q5 | A reason comes from a fixed list of four. The log counts each one. |
| Q6 | Tickets run it as a step. A quick fix on the main checkout can run the same command by hand. |
| Q7 | Formamorph first. FormamorphServer, Stand and Fight and Cross Talk join later, so the shared parts must not assume one repo or one language. |
| Q8 | One useful fault per changed line: conditions, comparisons, logic, removed calls and removed blocks. |
| Q9 | Changed lines in `src/views` are skipped, and the report lists them as not checked. |
| Q10 | A run works for 10 minutes at most, high-risk code first. It lists the lines it did not reach. |
| Q11 | It runs on server-pc, in its own queue beside the gate lane. The first ticket measures this. |
| Q12 | A ticket waits for its check before prepare. A check waits at most 5 minutes in its queue, then gives up. (Added 2026-12-29, after the review.) |

## User Stories

1. As the user, I want each ticket's changed lines tested with real faults, so that I know its tests can catch a bug.
2. As the user, I want the tool to pick the faults, so that an agent does not grade its own work.
3. As the user, I want the check to never block a landing, so that a tool mistake costs little.
4. As the user, I want each reason to come from a short list and be counted, so that I can see when agents excuse real gaps.
5. As the user, I want unanswered findings counted too, so that silence shows.
6. As the user, I want a history of faults caught, faults missed, reasons and time, so that I can see the trend and later compare versions of the test bar.
7. As the user, I want the check off my PC, so that I can keep working.
8. As the user, I want gate runs to keep their speed while a check runs, and a cap on how long a ticket waits for its check, so that the check adds only a few minutes to a landing.
9. As a ticket session, I want one command that works out the changed lines and the tests itself, so that I pass no lists.
10. As a ticket session, I want at most one finding per line, with the line, the fault and the tests that ran, so that I can act without opening a report file.
11. As a ticket session, I want noise left out (text, class names, markup, log calls, default values), so that nothing pushes me to write a test the bar forbids.
12. As a ticket session, I want high-risk code checked first, so that a run that hits the limit still covers what matters most.
13. As a ticket session, I want the report to name every line it did not check and why, so that I never read silence as a pass.
14. As a ticket session, I want to retry only my findings after I add tests, so that I can prove each new test catches its fault.
15. As a ticket session, I want an unchanged line to get the same fault on every run, so that a finding cannot disappear by chance.
16. As a ticket session, I want a clear "not run" line when the server is off or unreachable, so that I can go on.
17. As a session that is killed mid-run, I want the server run stopped and its queue freed, so that nothing keeps using the CPU.
18. As a session on the main checkout, I want to run the check on my own edits, so that a risky quick fix gets the same look.
19. As a later adopter repo, I want to join by naming my own command in the ticket config, so that C# and Python projects can use their own mutation tool.

## Implementation Decisions

**Two parts**

- **The shared runner lives in `~/.claude/hooks`.** It finds the base and the changed lines, claims the server, sends the tree, starts the repo's command, prints the report and writes the log. It knows nothing about TypeScript or Stryker.
- **The repo command lives in Formamorph's `scripts/`.** It picks faults and tests, runs Stryker and prints results. The ticket config names it in a new `mutationCheck` entry. A repo without that entry has no check.
- **The contract between them is one input and a stream of lines.** The runner gives the command a JSON input: the base, the changed lines, the worker count and, for a retry, the findings with their test files. The command prints one JSON line per checked fault (file, line, fault, status, tests that ran) and one per skipped line (file, line, cause). Each line starts with a fixed marker, because Stryker logs to the same stream. The command prints each line at once, so a stopped run keeps what it has.
- **The input's shape** (ruled for ticket 01, 2026-12-29): `{ base, changed: { "<file>": [line numbers] }, workers, retry?: [{ file, text, occurrence, fault?, tests: [...] }] }`.
  - `changed` lists all changed files, test files included. The command takes "the test files the ticket changed" from it and never asks git, so a run on the main checkout does not pick up another session's tests.
  - `occurrence` counts equal lines in the whole file. `fault` is the same text that the result line printed, and it is specific enough to find one fault again. It is left out for a line that no test reached; the command then chooses as in a first run.
  - A retry still gets the full `changed` list, so it runs the same tests plus `tests`. The command prints "changed since" for a finding whose line is gone.

**What gets broken**

- **Changed lines** are the lines added or edited since the ticket's merge base. On the main checkout they are this session's uncommitted edits, plus `--files`, as in the gate runner.
- **Kept fault types:** conditions, comparisons, logical operators, arithmetic and assignment operators, booleans, removed calls, removed or swapped built-in methods, removed blocks and emptied functions.
- **Removed calls need one addition.** Stryker removes a plain call such as `save(x);`. It has no fault for `await save(x);`, `void save(x);` or `s?.save(x);`. Our plugin adds those to Stryker's fault list. The command stops with a clear error if a Stryker update moves that list.
- **Left out:** arrays, strings, objects, optional chaining and regular expressions. In the trial, dropping them cut 264 weak lines to 149. Many were noise, such as a placeholder string in a default empty array. An ignore plugin also leaves out class names, markup attributes that hold only text or style, and log calls. It leaves out a boolean that is only a default value too: a destructuring or parameter default, or the right side of `??`. The test bar calls a test of a default a change detector. The `??` itself is still checked. (Ruled for ticket 01, 2026-12-29.)
- **One fault per line,** chosen by a hash of the file path and the line's text. An unchanged line keeps its fault. A fault belongs to the line it starts on, and all of its code must be on changed lines.
- **A Stryker checker plugin makes the choice.** It runs after Stryker has set aside the faults that run at load, so it picks only from faults that can be tested. The reporter leaves out the faults it rejects.
- **Lines with nothing to test:** a line whose only faults run at load is listed as not checked, because Stryker cannot judge those faults reliably. Lines with no possible fault are printed as one count per file.
- Test files, test helpers, type files, dev fixtures, the design-system showcase and translation catalogs are not checked.

**Which tests run**

- The test files the ticket changed, plus the test files named after each changed module.
- A changed module with no test named after it also gets the tests that import it directly.
- A test under `src/views` runs only when the ticket changed it.
- Tests that read files are left out, by the kept-protection script's `isScanner` rule. A module whose only tests are left out is listed as not checked, with that cause.
- **Lines that no chosen test reaches make one finding per file,** not one per line.
- With no test to run, the command does not start Stryker, because Stryker would then run the whole suite. The files become findings of that same kind.

**Time limit**

- The 10 minutes start when the checkout is ready. The queue, the checkout and the install do not count. Stryker's first test run counts.
- A check waits at most 5 minutes in its queue. After that it prints "not run: queue" and logs it.
- The ticket waits for its check before prepare.
- High-risk modules go first, in a Stryker run of their own when there are any. "High risk" is the test ledger's existing deep-coverage area match, so there is one list.
- At the limit the runner ends its session, and the server kills the command, as it does for a lost session. A changed line without a result is listed as "out of time".
- A fault gets 30 seconds more than its tests normally take, as in the kept-protection script. A timeout has its own count. It is neither caught nor a finding.
- A fault that ends in a tool error is listed as not checked.

**Server**

- It uses the gate lane's script and transport under **its own root folder**, `/srv/mutation-lane`. So it has its own claim, uploads, git store, worktrees and `node_modules` installs, and neither lane can touch the other's files. The cost is one more install per lockfile. One check runs at a time across all repos.
- It runs at low CPU priority with a fixed worker count. The first ticket sets that number by measuring.
- The gate lane's Off switch also stops new checks. The script reads that one flag, whatever its root is.
- Test timing pauses while a gate run holds the claim. It must read both claims, or its times would be wrong.
- **"Not run" is a result.** The check prints it with the cause, logs it and exits 0. Causes: the server is off or unreachable, the queue took too long, a named test fails before any fault is tried, or no source line changed. It never moves to the main PC by itself. A `--local` flag runs it there with 4 workers.
- **Sandboxes:** each run first clears what a killed run left. On the server they go in the check's worktree. On the PC they go in the main checkout, never in a ticket worktree, because removing the worktree could follow the link to `node_modules`.

**Answers**

- The report numbers its findings (`M1`, `M2`). The agent answers in the ticket's `## Landed` section, one line per finding:
  - `M1 test: <test name>`
  - `M2 same-behavior: <why>`: the broken line behaves the same.
  - `M3 tested-elsewhere: <test file>`: a named test outside the run catches it.
  - `M4 bar-forbids: <why>`: the test bar rules out that test.
  - `M5 known-debt: <why>`: a real gap, left open.
- The runner stores each finding in the ticket's state folder: file, line text, which one of several equal lines, and fault. A finding keeps its number for the ticket's life. New findings get the next numbers.
- `--again` retries only the stored findings. It also runs each file that a `tested-elsewhere` answer names. A `test` or `tested-elsewhere` answer counts as proven when its fault is caught. A finding whose line changed reads "changed since" and is not retried.
- A finding for unreached lines is retried on all of its lines. It counts as proven when the tests reach all of them. A fault still missed there becomes a finding of its own.
- Prepare reads the answers and adds the counts to the log once, after its gates pass, unanswered ones included. It prints unanswered findings and never refuses because of them.
- A run on the main checkout has no ticket, so it takes no answers. A test that another session's edit breaks gives "not run".

**Log**

- `mutation-runs.jsonl` sits beside the gate-run log. One line per run: date, repo, branch, host, wait, seconds, lines checked, faults caught, timeouts, findings by fault type, lines skipped by cause, lines out of time, and the cause when it did not run. Prepare's line adds the count per answer and fault type, and how many are proven.
- Paths and code never go into the log.

**Docs**

- The implement workflow doc and Formamorph's Implement protocol gain the step: start the check in the background when the gates are green, start the review, then fold in both.
- The answers go in a third list in `## Landed`, **Mutation check**, beside "Not verified" and "For you". For a ticket whose code is in another repo, that section is in this checkout.

## Trial Results

Stryker 10.1.1 on Vitest 5.0.5, main PC, 4 workers, 2026-12-29. "Full" is every fault with every test named after a changed module. "Lighter" is close to this spec. Several runs shared the PC, so times are rough.

| Commit | Lines | Full | Lighter | Findings, full | Findings, lighter |
|---|---:|---:|---:|---:|---:|
| d891075cf | 47 | 136 s | 41 s | 7 | 2 |
| a323943fd | 61 | 330 s | 329 s | 11 | 4 |
| 5e6fe0b3c | 68 | 349 s | 220 s | 14 | 5 |
| ce7213e0e | 146 | 911 s | 344 s | 33 | 5 |
| 973441eab | 206 | 179 s | 156 s | 6 | 1 |
| 4becc23a0 | 285 | 5,081 s | not run | 35 | about 14 |
| a12b5b51b | 407 | 16,303 s | 202 s | 57 | 27 |
| e31f35b8a | 509 | 2,205 s | not run | 101 | about 44 |

- **"Lines"** are all changed source lines, `src/views` included. Many are blank, comments or closing brackets. Of 1,729 lines, 641 had a fault of any type. Outside `src/views`, 447 of 1,628 had a kept fault.
- **The two "not run" rows** took 1,249 s and 2,126 s in an earlier light version that kept every fault type. Their finding counts come from the full run's results for the chosen faults. Both would probably hit the 10-minute limit.
- **False findings:** 15 of 44 across the six lighter runs, all in a12b5b51b. Older `src/views` tests catch those faults. `tested-elsewhere` is the answer for them.
- **What one fault per line misses:** a run finds about 58% of the lines that all useful faults would find (87 of 149).
- **Extra faults:** Stryker's line ranges also ran faults nested inside the chosen one, up to about three times as many. Testing only the chosen fault should cut the time.
- **Setup time:** type-check stripping and copying unneeded folders cost about 40 s of the first run. Turning the stripping off and leaving those folders out took most of it away.

## Testing Decisions

- **Two seams, both command lines.** A good test runs the command and asserts what a session sees: the report, the exit code and the log line.
- **The shared runner** is tested in temp git repos with a fake repo command and the gate-lane tests' fake ssh. Cases:
  - A finding prints, is logged and exits 0.
  - The limit stops the command, keeps finished results and lists the rest as out of time.
  - The server is off or unreachable, or the queue takes longer than its cap.
  - An Off flag set for the gate lane stops a check.
  - A killed session frees the claim.
  - A gate run and a check hold their claims at the same time.
  - Prepare counts each answer and lands with unanswered findings. When prepare runs twice, each answer is counted once.
  - A `tested-elsewhere` file that does not catch the fault stays unproven.
  - A finding keeps its number after lines move.
- **The repo command** is tested on a small fixture module with a known weak test and a known strong test. Cases:
  - The weak line is a finding and the strong line is not.
  - A changed line in `src/views`, a class name, a log call and a load-time line are each skipped with the right cause.
  - The same line gets the same fault twice.
  - `--again` turns a finding into a caught fault after the test is fixed.
  - A failing test gives "not run" and names the test.
  - With no tests, Stryker does not start.
  - Lines that no test reaches make one finding per file.
  - A removed `await` call is a fault.
  - A timeout is not counted as caught.
- **Prior art:** the gate-lane tests in `~/.claude/hooks`, and the kept-protection tests in `scripts/`.

## Stop Gate for the First Ticket

The first ticket proves the server choice (Q11) before anything is built on it. It runs the lighter check on past commits on server-pc and reports:

1. Whether Stryker runs there, and its times beside the table above. **Pass: the six commits that finished in the trial finish within 10 minutes, also beside a gate run.**
2. A gate run's time alone and beside a check: three pairs, in turns, compared by median. Each gate run starts without its pass record (`.test-record.json`), because a repeated run is narrowed. **Pass: under 10% slower, with no new timeouts.**
3. Whether the check gives the same findings alone and beside a gate run. **Pass: the same.**
4. The worker count that passes all three.

If no worker count passes, the user chooses again between the gate queue and the main PC.

## Out of Scope

- Any change to the test bar, and any score that blocks a landing.
- The bench that compares test bar versions on past bugs. This effort's log is meant to feed it.
- FormamorphServer, Stand and Fight and Cross Talk.
- Checking whether a test expects the right answer. A fault check cannot see a test that agrees with wrong code.
- Fixing the weak lines the trial found.
- Finding a new test that catches nothing because another test already covers the line, and tickets that change only tests.
- Showing the check on the server's control page.

## Further Notes

- Test-sweep's kept-protection check stays as it is. It compares whole modules before and after a test moves, which is a different question.
- **Read the log after about 30 tickets:** findings per ticket, the share of each reason, and minutes per run. Many `same-behavior` or `bar-forbids` answers mean the fault types need trimming. Many `known-debt` answers mean the tests do.
