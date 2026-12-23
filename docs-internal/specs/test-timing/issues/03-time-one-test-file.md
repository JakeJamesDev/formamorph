# 03: Time One Test File

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: high, because of concurrency: parallel sessions write one record at the same moment, and a lost entry shows in no gate.
Spec: `docs-internal/specs/test-timing/spec.md` (The command; Kinds and starting limits; The record; Q1 to Q5, Q10, Q15 to Q17, Q20)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and then writes this ticket's `Status:` and `## Landed` here.

A session names a formamorph test file and its kind of work. The command prints the expected time and the limit, runs that file alone, and gives one of four verdicts: stamped, over, not settled, or no verdict for a red run.

It is the first full path through the workflow: expectation, one Vitest run, comparison and record. An "over" verdict only prints here; ticket 04 makes it a miss that stays open. The starting limits are the table in the spec. "Not settled" starts at 60% CPU use, sampled during the run, and ticket 05 corrects it.

This ticket owns three shared shapes that later tickets build on: the record file, the per-repo entry (run command, parser, limits), and the parser's result (each test's name, state and time, the file total, and startup time when the runner knows it).

## Acceptance criteria

- [ ] The expected time and the limit print, and are recorded, before the runner starts.
- [ ] An arithmetic test with a 2 s delay is over on its first green run. Without the delay it is stamped with one line of output.
- [ ] A file over its limit runs up to two more times and the fastest run counts. A run that is slow once and fast on the repeat is stamped.
- [ ] A file that stays over on a busy machine is "not settled" and is not stamped.
- [ ] A red run gives no verdict and keeps the expectation for the first green run.
- [ ] The first test of a file has its own allowance. A slow second test is still over.
- [ ] The output shows tests, setup and startup apart. A 2 s once-per-file setup shows as setup and puts the file over.
- [ ] The kind, the amount and the limit print beside the result. An amount for pure logic is refused.
- [ ] A stated real wait is added to the limit.
- [ ] Two commands that end at the same moment both keep their entries. An unreadable record is reported and never stops the test run.
- [ ] The record is in the shared git folder, so a run in a ticket worktree and one in the main checkout use the same file.
- [ ] The timing reporter lives in `~/.claude` and is passed on the command line. No file in formamorph changes.
