# 01: Check a Change's Lines

Status: done
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: the spec settles the design, and a fixture with a known weak and a known strong test proves the result. It adds a new command and changes no gate or test selection.
Spec: `docs-internal/specs/mutation-check/spec.md` (Q3, Q8 to Q11, "What gets broken", "Which tests run", "Stop Gate for the First Ticket")

## What to build

One Formamorph command that takes a base and a list of changed lines, breaks each line once, runs the tests and prints what the tests missed. It then goes to server-pc by hand, to prove the server choice before anything is built on it.

- Input and output follow the spec's contract: one JSON input, then one marked JSON line per checked fault and per skipped line, printed at once.
- The command owns everything about Stryker: the fault types, the added removed-call faults, the checker plugin that keeps one fault per line, the ignore plugin, the test choice, high-risk modules first, the 30-second allowance and the sandboxes.
- A retry input runs only the given findings, with the given test files added.
- It reuses the kept-protection script's `isScanner` rule and the test ledger's area match. Neither list gets a copy.
- Every Stryker package that the command imports is a declared dev dependency at the version of Stryker itself.

**Order:** do the server measurement as soon as the command checks one commit correctly. If the stop gate fails, stop and send the numbers to the spec session.

**Server measurement:** use a separate folder on server-pc, by hand, with no change to the gate lane or its script. Before the first timed run, tell the user the expected time and wait for a go. Do not time while another session's gate run holds the claim. The commits are the eight in the spec's trial table. The trial scripts are in the author's temp folder and can be gone; the spec has every setting that matters.

## Acceptance criteria

- [x] On the fixture module, the weak line prints as missed and the strong line as caught. *Verified: test "prints the weak line as missed and the strong line as caught".*
- [x] Each checked line runs exactly one fault. The same line gets the same fault on a second run. *Verified: fixture tests: one fault per line, same fault on a second run.*
- [x] A removed plain call, `await` call, `void` call and optional call are each a fault. A Stryker version whose fault list moved stops the command with an error that says so. *Verified: tests for the four call forms and the moved fault list.*
- [x] A line in `src/views`, a class name, a log call, a boolean default value and a line whose faults all run at load are each skipped with the right cause. Lines with no possible fault are one count per file. *Verified: skip-cause tests in `scripts/mutationCheck.test.mjs`.*
- [x] A module with no test named after it gets the tests that import it. Lines that no chosen test reaches are marked, so that the report can group them per file. *Verified: fixture tests for a module found by its importers and for unreached lines.*
- [x] With no test to run, Stryker does not start. *Verified: fixture test with no test to run.*
- [x] A test that fails before any fault is tried ends the run with that test's name. *Verified: fixture test with a test that fails first.*
- [x] A timeout and a tool error each have their own status. *Verified: fixture tests for timeout and tool error.*
- [x] A stopped run has already printed its finished results. The next run clears the sandbox it left. *Verified: early-printing test (it failed when results were held to the end) and the leftover sandbox test.*
- [x] In a ticket worktree on Windows, no sandbox and no link to `node_modules` is made inside the worktree. *Verified: worktree test (it failed with the sandbox inside the worktree).*
- [x] A retry input runs only its findings, and a fixed test turns the finding into a caught fault. *Verified: retry tests.*
- [x] The Landed section answers the four points of the stop gate, with a table of times per commit and worker count, and says pass or fail for each. *Verified: the section below.*
- [x] The measured worker count, or the failure, is sent to the spec session. *Verified: sent to `mutation-check — spec` on 2026-12-29.*

For you: if no worker count passes, choose between the gate queue and the main PC. Ticket 02 waits for that.

## Landed

`node scripts/mutationCheck.mjs <input.json>` checks the changed lines. The worker count is input, so no server default is set.

### Stop gate (server-pc, 2026-12-29)

**The stop gate did not pass. The user then chose server-pc with 4 workers and relaxed point 3 (spec, Q13).**

| Point | 4 workers | 8 workers |
|---|---|---|
| 1. The six commits finish within 10 minutes, also beside a gate | pass | pass |
| 2. Gate under 10% slower, no new timeouts | pass (+8.4%) | fail (+13.1%) |
| 3. Same findings alone and beside a gate | fail | pass |

4. No worker count passes all three.

Check times in seconds:

| Commit | 4 alone | 4 beside gate | 8 alone | 8 beside gate |
|---|---|---|---|---|
| d891075cf | 15 | 13-18 | 12 | 12-13 |
| a323943fd | 148 | 204-215 | 107 | 107-157 |
| 5e6fe0b3c | 77 | 118-125 | 61 | 104-106 |
| ce7213e0e | 164 | 159-228 | 134 | 191-210 |
| 973441eab | 72 | 68-87 | 65 | 92-94 |
| a12b5b51b | 84 | 115-132 | 64 | 65-76 |
| 4becc23a0 (not one of the six) | 333-339 | not run | 253 | not run |
| e31f35b8a (not one of the six) | over 600 (killed) | not run | 540-600 | not run |

Gate times in seconds, at e31f35b8a, in turns:

| Gate run | Three runs | Median |
|---|---|---|
| alone | 598, 557, 554 | 557 |
| beside checks at 8 workers | 636, 630, 630 | 630 |
| beside checks at 4 workers | 604, 601, 609 | 604 |

- No test timed out. `EntityCard.test.tsx` failed in 2 of 3 runs alone and 1 of 3 beside 4 workers.
- The flipped finding: `src/lib/gameActions/turnActions.ts:550`, fault `ConditionalExpression@37+0:57 true`, a323943fd at 4 workers. One run beside a gate caught it. The other 7 runs of this commit missed it.
- e31f35b8a at 8 workers: `castNames.ts:116`, `playReadsFrom.ts:23`, `turnActions.ts:564` and `turnActions.ts:842` differ between three runs. All three runs overlapped another session's gate run.

### Not verified

- The cause of the findings that differ. A test that fails at random under load is probable.

### For you

- The command keeps Stryker's unary and update faults. The spec's kept list does not name them.
- The command does not use the `base` input.
