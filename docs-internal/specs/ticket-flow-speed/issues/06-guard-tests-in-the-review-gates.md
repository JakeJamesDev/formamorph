# 06: Guard Tests In The Review Gates

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It changes what the test gate runs. A mistake can drop tests from the review run without a red, and the gate list itself is outside git.

## What to build

The review run shows a failed guard test before prepare does (Q28). Ten real red prepares in 3.5 days came from `scripts/testSelection.test.mjs` (8) and `scripts/buildDecision.test.mjs` (2). The review gates run the `node` test project only, and `*.test.mjs` files are in the `dom` project.

- Measure both files alone, 5 runs each, and record the seconds. If either takes over 30 s, stop and send the numbers to the spec session.
- Give the test gate a way to run named test files as well as its selection, so that one review gate line runs the `node` project's affected tests plus the two files. The files run whether or not the change reaches them.
- The named files are arguments in the gate line, not a list in the script.
- The gate list (`.claude/ticket-worktrees.json` in the main checkout) is not in git. Do not edit it. Write the new `reviewGates` line in the `## Landed` section; the spec session puts it in after the landing.
- A branch cut before this ticket lacks the new argument. Say in the `## Landed` section what that branch's review run prints.
- The script's usage text names the new argument.

## Acceptance criteria

- [x] The seconds of 5 runs of each file are in the `## Landed` section. Timed after `ticket_gates.py --wait`, through `scripts/runTests.mjs`.
- [x] The gate, given the new argument, runs the two files with a change that reaches neither (a test on the listing). `affectedTests.test.mjs`: "adds the named files of another project to a node run, though the change reaches neither".
- [x] The gate, given the new argument and `--project node`, still runs every affected `node` test (the listing equals today's plus the two files). Same test: the ran list is the affected node test plus both named files. Also the real line on this branch: 19 node files, then the 2 named files.
- [x] Without the argument, the listing is the same as before the change. `affectedTests.test.mjs` "runs the affected node tests and nothing else without --also"; the existing `narrowedRerun.test.mjs` cases pass unchanged.
- [x] A named file that does not exist is an error, not a silent skip. "refuses a named file that does not exist, and runs nothing" (exit 2); a folder is refused too. Without the check, vitest skipped the missing file and exited 0.
- [x] The `## Landed` section holds the exact `reviewGates` line for the spec session.

## Landed

**The `reviewGates` line** (replaces the third entry):

```json
"node scripts/affectedTests.mjs {base} --project node --also scripts/testSelection.test.mjs --also scripts/buildDecision.test.mjs"
```

**Seconds**, each run started after `ticket_gates.py --wait`, through `node scripts/runTests.mjs run <files>`. No gate run overlapped: the last run log line before them (a prepare) ended about 09:51:32Z.

| Files | Runs (s) |
|---|---|
| `scripts/testSelection.test.mjs` alone | 30.2, 23.4, 21.8, 20.4, 20.3 |
| `scripts/buildDecision.test.mjs` alone | 23.6, 24.1, 23.4, 22.7, 20.5 |
| Both in one vitest call (Q40) | 20.3, 21.3, 20.9, 21.1, 25.8 |

The first `testSelection` run is a cold start. The real line on this branch took 43 s with both calls, against 33.3 s for the review test gate without `--also`.

**A branch cut before this ticket** prints `Usage: node scripts/affectedTests.mjs <base> [--list | --plan | --project <name>]` on that gate and exits 2. Its review run is red on the test gate until it rebases. The old `gateOptions` returns null for the new line (checked on the base's copy).

**For the gate note (ticket 01):** `runTests` returns `results` for both calls and `selectionResults` for the selection call only. The note reads `results`; the narrowed-rerun record reads `selectionResults`.

**Not verified:** none.

**For you:** none; nothing here is player-facing.
