# 07: Trial: New Tests and Report

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: it collects recorded results and applies marks that are already set.
Spec: `docs-internal/specs/test-timing/spec.md` (The trial, part 4; Q23)

## What to build

The last part of the trial, on new tests, and the report the user decides from.

It needs three landed tickets that add tests and used the command. The spec session asks the next such ticket sessions, from any effort, to use it. This ticket starts when all three have landed.

## Acceptance criteria

- [ ] For each new test file of the three tickets, the report shows the expectation written before the run, the first green result, and any correction with its reason.
- [ ] The report says how many expectations were met, how many were corrected, and in which direction they missed.
- [ ] The report names any new test file that skipped the command.
- [ ] All four questions of the trial are answered with a number against their mark. A failed mark names the change the spec gives for it.
- [ ] If a limit changes, it is replayed on the check group first, and the result is in the report.

For you: decide from the report: go on with tickets 08 to 13, change the design, or stop after ticket 02.
