# 12: Hook Tests Join

Status: ready-for-agent
Blocked by: 11
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: a new parser and repo entry, with ticket 11 as the example.
Spec: `docs-internal/specs/test-timing/spec.md` (Runners; Q14, Q22)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and then writes this ticket's `Status:` and `## Landed` here.

The timing command works on one Python test module in `~/.claude`. The module runs on one worker in verbose mode, so that tests under 1 ms are listed and the module does not compete with itself.

## Acceptance criteria

- [ ] One hook test module goes through all four steps.
- [ ] Every test of the module is in the result, those under 1 ms included.
- [ ] A 2 s delay in a test is over on its first green run. A 2 s once-per-class setup shows as setup.
- [ ] The hook refuses a first direct run of a new test module.
- [ ] The normal hook test run still splits its work over several workers.
- [ ] The table of sampled modules, their times and the limits is in `## Landed`, and the user has approved the limits.
