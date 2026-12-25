# 09: Suite Times That Hold Still

Status: ready-for-agent
Blocked by: 07
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: high, because of concurrency and stored history: gates and direct runs write one file, and a lost or reset history hides every later slowdown.
Spec: `docs-internal/specs/test-timing/spec.md` (The record; Watching for slowdowns; Q3, Q6, Q10)

## What to build

Formamorph's timing history survives a dependency install, and a suite can no longer get slower without a sign. The history moves to the shared git folder. Each test file gets a suite reference that holds still: the median of its first 5 green suite runs.

A suite never opens a miss. It names the files to time alone.

This ticket owns one more field of the gate note, which ticket 10 reads: the files that hold new tests.

## Acceptance criteria

- [ ] The present history moves over once, and no test loses its recorded runs.
- [ ] A dependency install, a ticket worktree and the main checkout all use the same history.
- [ ] A file at 2× and 0.5 s over its suite reference is named as one to time alone, in the gate's `warnings`.
- [ ] A drift that passes the 5-run check is named.
- [ ] When many files are over in one run, one line gives the count and says that the cause is shared.
- [ ] The gate note lists the files that hold new tests, inside its size limit.
- [ ] A warning line cut for length never ends in half an emoji.
- [ ] Two runs that end at the same moment both keep their results.
- [ ] A history that a run cannot read is never replaced by an empty one. On 2026-12-23 the history fell from 42,833 tests to 30,481, with no dependency install that day.
- [ ] With no history and no `~/.claude` folder, the suite runs as it does today.
- [ ] A changelog fragment is written.
