# 02: Gates Print Those Warnings

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: one more read of a note the runner already parses.
Spec: `docs-internal/specs/test-timing/spec.md` (Watching for slowdowns; Q12, Q14)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and then writes this ticket's `Status:` and `## Landed` here.

A session that runs the gates sees the slow tests without opening the log. The gate runner prints a gate's `warnings` under its `PASS` or `FAIL` line, for any repo whose gate writes them.

## Acceptance criteria

- [ ] A green gate with warnings prints them under `PASS`. A red gate prints them after its failure tail.
- [ ] A gate with no `warnings` field prints exactly what it prints today.
- [ ] Warnings never change the exit code.
- [ ] A run on the server lane prints the same lines as a local one.
- [ ] The run log keeps the warnings in the gate's entry.
- [ ] One real gate run in formamorph shows the lines, and its output is quoted in `## Landed`.
