# 04: View Test Cost

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: A measurement with a clear output and a reproduction: three named files, timed alone. It changes no code, so nothing wrong can land.

## What to build

A short note that says where a slow view test spends its time. The `GameViewer` and `WorldEditor` view tests hold 59% of all test time, and 603 tests run past 2 seconds. The cause is not confirmed. This ticket measures it and changes no test and no source (ruling Q2 in the spec).

- Pick three of the heaviest view test files: two for `GameViewer`, one for `WorldEditor`. The slow-test timing cache ranks them.
- For each file, time the shares per test: module import, the view mount, user events, and waits.
- Run each file alone, one at a time, after the gate lock is free. Never run the full suite.
- Temporary timing code stays out of the commit.
- Write the result to a note under the working notes folder, in a folder named for this ticket: the numbers per file, the largest cost, and a recommendation to start a view test effort or not, with the saving it could reach.

## Acceptance criteria

- [x] The note names the three files and why they were picked. (the note's "The three files" table, ranked from the timing cache)
- [x] The note gives, per file, the time share of import, mount, user events and waits, with the wall time of each run. ("Time shares per file"; every figure read from the run output files)
- [x] The note names the largest cost and the evidence for it. (the reveal wait; two green switch-off runs in each `GameViewer` file, against the baselines)
- [x] The note ends with a recommendation and an estimate of the saving per prepare. ("Recommendation" is the last section, with the arithmetic)
- [x] The landing commit changes no test file and no source file. (`git diff --stat` against Base lists the note and this ticket only)

For you: read the note's recommendation and decide whether a view test effort starts.

## Landed

**Not verified**

- No criterion is unticked. The saving per prepare is an estimate from three files. A full gate, warm or cold, was not measured. The 70 of 92 files and 95% figures come from a text match.

**For you**

- For you: read the note's recommendation and decide whether a view test effort starts. It is the last section of [notes.md](../../../notes/view-test-cost/notes.md).
