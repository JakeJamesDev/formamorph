# 06: Trial: Existing Tests

Status: ready-for-agent
Blocked by: 05
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: medium, for judgment: whether a flag taught us anything is settled by no gate, and it decides the design.
Spec: `docs-internal/specs/test-timing/spec.md` (The trial, parts 1 to 3; Q23)

## What to build

The first three parts of the trial, on the 87 files the spec names. The result says if the command measures the same thing twice, catches planted faults, and gives useful flags.

The planted tests live in the ticket worktree and are never committed. Before the two passes, the session gives a time and waits for the user's go-ahead. It changes no limit and fixes no test.

## Acceptance criteria

- [ ] Both passes ran over every file, and the share of files with the same verdict is reported against the 95% mark.
- [ ] Each planted fault is caught: a 2 s delay in an arithmetic test, a 2 s once-per-file setup, and a slow case added to an old file.
- [ ] Every flagged file has one of the three endings from the spec, with the evidence for it. The useful share is reported against the one-half mark, overall and by kind.
- [ ] The measured time of one pass is reported, with the part that repeats took.
- [ ] The results are in a trial report beside the spec. The pass marks in it are the spec's, unchanged.
- [ ] The planted tests are gone, and the timing record holds no entry for them.

For you: read the flagged files and their endings in the trial report, and say if you would call them useful.
