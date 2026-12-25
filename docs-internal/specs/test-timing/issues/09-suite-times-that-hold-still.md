# 09: Suite Times That Hold Still

Status: ready-for-human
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

- [x] The present history moves over once, and no test loses its recorded runs. A move of a copy of the real history kept all 50,534 tests with equal runs. `slowTestHistory.test.mjs` proves that the old file is read once.
- [x] A dependency install, a ticket worktree and the main checkout all use the same history. `.git/test-suite-times.json`, tested with a real worktree and with the old file deleted. The gate server's tickets share its store in the same way.
- [x] A file at 2× and 0.5 s over its suite reference is named as one to time alone, in the gate's `warnings`. `suiteReference.test.mjs` tests both limits at their edge; `gateNote.test.mjs` tests the line in `warnings`.
- [x] A drift that passes the 5-run check is named. One test runs a slow drift through both checks: the 5-run check stays silent, and the reference names the file.
- [x] When many files are over in one run, one line gives the count and says that the cause is shared. More than 10 files. A replay of 102 slow tests over 58 real files gave one line in place of 160.
- [x] The gate note lists the files that hold new tests, inside its size limit. The gate run of 2026-12-25 07:06 UTC on server-pc noted this branch's 6 files. The list stops at 4,000 bytes and the count stays full.
- [x] A warning line cut for length never ends in half an emoji. Tested with a single emoji, a joined family and a flag.
- [x] Two runs that end at the same moment both keep their results. Four processes saved 40 results at once, over a lock that a dead run left. All 40 were kept.
- [x] A history that a run cannot read is never replaced by an empty one. On 2026-12-23 the history fell from 42,833 tests to 30,481, with no dependency install that day. Tested with a cut file, `{}` and zero bytes: the previous save goes on, and the broken file stays as a dated copy. A refused read changes nothing.
- [x] With no history and no `~/.claude` folder, the suite runs as it does today. A real Vitest run with no git, no history and an empty home folder is green with no warning.
- [x] A changelog fragment is written. `docs-internal/changelog.d/test-timing-09.md`.

## Landed

A mutation run broke 41 guards one at a time. 40 failed a test; the last one was dead code, which is gone. Coverage by lines, measured before the review fixes: `slowTestHistory.mjs` 98%, `suiteReference.mjs` 100%, `gateNote.mjs` 100%. The tool cannot see the reporter's child runs, so its 48% is too low.

Two rules go a little past the rulings. A run on one worker sets no reference, because it is a solo run. A run with its tests filtered by name sets none either.

**Not verified**

- No file has a real suite reference yet. Each needs 5 green runs with at least as many files as workers, so the first file to time alone can only show after that.
- The file count of the slow run on 2026-12-24 at 01:24 is unknown. The replay used 102 tests over 58 files that I picked.
- The flush that protects a save from a power cut has no test.

**For you**

- Nothing to do. Checkouts on an older branch keep the old file until they rebase, so their runs before that do not reach the new history.
