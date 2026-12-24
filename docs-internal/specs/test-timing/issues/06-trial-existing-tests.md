# 06: Trial: Existing Tests

Status: ready-for-human
Blocked by: 05
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: medium, for judgment: whether a flag taught us anything is settled by no gate, and it decides the design.
Spec: `docs-internal/specs/test-timing/spec.md` (The trial, parts 1 to 3; Q23)

## What to build

The first three parts of the trial, on the 90 files the spec names. The result says if the command measures the same thing twice, catches planted faults, and gives useful flags.

The planted tests are never committed. A worktree shares the main checkout's timing record, so they run in a private clone whose folder is named `formamorph`, which gets a record of its own. Before the two passes, the session gives a time and waits for the user's go-ahead. It changes no limit and fixes no test.

## Acceptance criteria

- [x] Both passes ran over every file, and the share of files with the same verdict is reported against the 95% mark.
  - 90 files in each pass. 86 have the same verdict, 95.6%: met, by one file.
- [x] Each planted fault is caught: a 2 s delay in an arithmetic test, a 2 s once-per-file setup, and a slow case added to an old file.
  - 3 of 3 are "over" with a miss opened, in a private clone. Two were first "not settled" on a busy machine and were run again.
- [x] Every flagged file has one of the three endings from the spec, with the evidence for it. The useful share is reported against the one-half mark, overall and by kind. The mark counts every flag. The share for flags on startup alone is also shown, because half of the healthy screen files in ticket 05's sample were over on startup.
  - 39 flagged files, each with an ending and its evidence. 22 are useful, 56%: met. By kind: logic 50%, script 91%, scan 100%, component 29%, screen 25%. Startup alone: 2 of 4.
- [x] The measured time of one pass is reported, with the part that repeats took.
  - 22.9 and 19.6 minutes; repeats took 13.8 and 11.8 of them.
- [x] The results are in a trial report beside the spec. The pass marks in it are the spec's, unchanged.
  - [`trial-report.md`](../trial-report.md). Its pass marks are the spec's four rows, unchanged.
- [x] The planted tests are gone, and the timing record holds no entry for them.
  - The clone and its planted files are deleted. A search of the shared record for them finds nothing.

For you: read the flagged files and their endings in the trial report, and say if you would call them useful.

## Landed

The report is [`trial-report.md`](../trial-report.md). No limit and no test changed.

**Results against the pass marks**

| Question | Result | Mark |
|---|---|---|
| Planted slow tests caught | 3 of 3, two on a second try | Met |
| Same verdict in both passes | 86 of 90, 95.6% | Met, by one file |
| Useful flags | 22 of 39, 56% | Met overall; component (29%) and screen (25%) miss it |
| Worth the wait | 22.9 and 19.6 min a pass; 1.7 s for a typical file | The user decides |

**What the next step should know**

- All 7 `GameViewer` files in the trial are over on startup, in both passes. A new one like them would open a miss at once.
- On a busy machine the command often cannot settle a slow file. Pass 1 stopped itself twice for this, and the counted run waited for a quiet machine.
- A file with two flags takes the ending of its most useful one. This rule was set after the passes; the report says so and shows the share for the close calls: 51% to 64%.
- The report lists 11 files that could be faster. Six of them need one line, `// @vitest-environment node`, for all or part of the gain. None is fixed here.
- The raw results and scripts are in the spec session's shared notes folder, in `t06-trial/`. It is outside the repo and may not last.

**Checks**

- `ticket_gates.py` is green. The diff holds only documents, so no test was added.
- Two reviewers read the diff against the standards and the spec. The second recounted the results from the raw data. Their findings are in the report; one ending went down after it.

**Not verified**

- None: every criterion is met. The trial does not show how the command behaves in real use on a busy machine; part 4 of the trial (ticket 07) covers real use.

**For you**

- read the flagged files and their endings in the trial report, and say if you would call them useful.
