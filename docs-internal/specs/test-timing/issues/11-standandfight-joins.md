# 11: StandAndFight Joins

Status: ready-for-agent
Blocked by: 08
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: a new parser and repo entry on the shape ticket 03 made.
Spec: `docs-internal/specs/test-timing/spec.md` (Runners; Q14, Q22)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and then writes this ticket's `Status:` and `## Landed` here.

The timing command works on one test class in StandAndFight, for the rules tests and for the Godot tests. The run asks for the results file on the command line.

The repo gets its own kinds and limits, from a sample of classes that ran alone. The user approves them.

## Acceptance criteria

- [ ] One rules test class and one Godot test class each go through all four steps.
- [ ] "Solo" is checked: every test of the class ran and no other test did. A partial run gives no verdict.
- [ ] An arithmetic test with a 2 s delay is over on its first green run, in both test projects.
- [ ] The time the build takes is not part of the result.
- [ ] The hook refuses a first direct run that filters to a new test class.
- [ ] The table of sampled classes, their times and the limits is in `## Landed`, and the user has approved the limits.
