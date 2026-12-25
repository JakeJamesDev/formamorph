# 13: List the Slow Existing Tests

Status: ready-for-agent
Blocked by: 10, 12
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: it reads stored times and limits and sorts them.
Spec: `docs-internal/specs/test-timing/spec.md` (Q9, Q21)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and then writes this ticket's `Status:` and `## Landed` here.

The user can see which existing tests are slowest for what they are, in each repo that has joined. One option of the timing command prints the list, worst first. It opens no miss and fixes nothing.

## Acceptance criteria

- [ ] Each line shows the test, its time, its kind's limit, how many times over it is, and if the time is solo or from a suite.
- [ ] The kind comes from the test's folder when the file has no expectation.
- [ ] Tests with a recorded reason are left out, and a count says how many.
- [ ] The list can be cut to one repo, one kind or the first few lines.
- [ ] A repo with no stored times says so and names the run that would give them.
- [ ] The first list of all four repos is in `## Landed`, ten lines for each.

For you: choose from the list what is worth fixing. Each fix is work of its own.
