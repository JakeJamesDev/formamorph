# 04: Misses, Causes and Baselines

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: the rules are settled in the spec, and recorded runs test each one.
Spec: `docs-internal/specs/test-timing/spec.md` (Causes; Watching for slowdowns; Q7, Q8, Q9, Q12, Q20)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and then writes this ticket's `Status:` and `## Landed` here.

A miss stays open until it has a cause, and a baseline holds still. A session can list open misses, close one, correct an expectation, raise a baseline, and give single tests in a file their own expectation.

## Acceptance criteria

- [ ] An "over" verdict opens a miss. It closes when a later run is inside the limit, or when the expectation is corrected with a reason.
- [ ] A solo run at 2× and 0.5 s over the baseline opens a miss. A run that is over only one of the two does not.
- [ ] A slow drift over many runs opens a miss.
- [ ] A faster run lowers the baseline by itself.
- [ ] To raise a baseline, the session names the new work, and the command shows the test file's diff since the stamp. With no diff it refuses, unless a flag records the user's yes.
- [ ] A machine cause closes a miss only after a later run meets the number.
- [ ] A corrected expectation keeps the first one beside it. The list of corrections groups them by kind.
- [ ] One test in a file can have its own kind, amount and reason, and the other tests keep the file's limit.
- [ ] A file over 10 s alone is flagged on its first solo run.
- [ ] Every command that prints a verdict also prints the count of open misses in the repo, when there are any.
