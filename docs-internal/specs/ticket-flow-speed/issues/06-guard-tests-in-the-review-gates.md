# 06: Guard Tests In The Review Gates

Status: ready-for-agent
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

- [ ] The seconds of 5 runs of each file are in the `## Landed` section.
- [ ] The gate, given the new argument, runs the two files with a change that reaches neither (a test on the listing).
- [ ] The gate, given the new argument and `--project node`, still runs every affected `node` test (the listing equals today's plus the two files).
- [ ] Without the argument, the listing is the same as before the change.
- [ ] A named file that does not exist is an error, not a silent skip.
- [ ] The `## Landed` section holds the exact `reviewGates` line for the spec session.
