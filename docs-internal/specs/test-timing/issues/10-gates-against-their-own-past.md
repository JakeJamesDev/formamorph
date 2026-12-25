# 10: Gates Against Their Own Past

Status: ready-for-agent
Blocked by: 08, 09
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: the run log already holds every number the comparison needs.
Spec: `docs-internal/specs/test-timing/spec.md` (Watching for slowdowns; Q7, Q12, Q18)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and then writes this ticket's `Status:` and `## Landed` here.

A slow typecheck or build gate shows up, and a skipped solo check shows up. The gate runner compares each fixed-scope gate with its own past on the same machine, and lists new tests that have no solo check.

The repo's gate config marks which gates have a fixed scope. In formamorph they are typecheck and the build gate.

## Acceptance criteria

- [ ] A fixed-scope gate at 2× and 5 s over its baseline, twice in a row, opens a miss. Once does not.
- [ ] The usual time prints before such a gate starts.
- [ ] Red runs, other machines and gates that select their tests are left out of the comparison.
- [ ] Lock wait is never part of the compared time, and it prints apart.
- [ ] A gate miss can be listed and closed with the timing command, like a file miss.
- [ ] After a test gate, the new test files with no solo check are named, up to a cap.
- [ ] A repo with no marked gate prints what it prints today.
- [ ] A replay over the logged runs is reported in `## Landed`, beside the spec's 5 of 475 and 2 of 276.
- [ ] A new test file whose solo runs were all "not settled" is listed as unchecked, until a run settles it.
