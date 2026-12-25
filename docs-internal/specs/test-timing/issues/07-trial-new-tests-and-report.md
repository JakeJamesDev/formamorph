# 07: Trial: New Tests and Report

Status: ready-for-human
Blocked by: 06
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: it collects recorded results and applies marks that are already set.
Spec: `docs-internal/specs/test-timing/spec.md` (The trial, part 4; Q23)

## What to build

The last part of the trial, on new tests, and the report the user decides from.

It needs three landed tickets that add tests and used the command. The spec session asks the next such ticket sessions, from any effort, to use it. This ticket starts when all three have landed.

## Acceptance criteria

- [x] For each new test file of the three tickets, the report shows the expectation written before the run, the first green result, and any correction with its reason. Real use section, checked against the record and transcripts; four landings are clean.
- [x] The report says how many expectations were met, how many were corrected, and in which direction they missed. 4 of 4 met; the group with an earlier plain run is apart.
- [x] The report names any new test file that skipped the command. Five files under "Never used the command".
- [x] All four questions of the trial are answered with a number against their mark. A failed mark names the change the spec gives for it. Results table.
- [x] If a limit changes, it is replayed on the check group first, and the result is in the report. No limit changed here; the 2026-12-23 change shows its replay.

For you: decide from the report: go on with tickets 08 to 13, change the design, or stop after ticket 02.

## Landed

**Not verified**

- Nothing is unticked. The plain-run check covers commands that name the file, so a folder run before an expectation would not show.

**For you**

- Decide from the [report](../trial-report.md): go on with tickets 08 to 13, change the design, or stop after ticket 02.
