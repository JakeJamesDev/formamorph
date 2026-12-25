# 08: Refuse an Untimed First Run

Status: ready-for-agent
Blocked by: 07
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: the gate guard is the in-repo example, with the same command parsing and the same kind of tests.
Spec: `docs-internal/specs/test-timing/spec.md` (The hook; The written rule; Q18)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and then writes this ticket's `Status:` and `## Landed` here.

A session cannot see a new test file's time before it has stated an expectation. The hook refuses the first direct run and names the timing command to use. The global test rules and the test bar carry the four steps.

The exact wording for the global instructions goes to the user before it is applied.

## Acceptance criteria

- [ ] A command that names a new test file with no expectation is refused, and the message holds the exact command to run.
- [ ] A folder run, a full suite, a gate and the timing command all pass.
- [ ] After the first check, any command may run the file.
- [ ] A test file that exists on the main branch passes, and so does any file in a repo that has not joined.
- [ ] A command that names two files, one of them new, is refused for the new one only.
- [ ] Another session's new file in a shared checkout never blocks a command that does not name it.
- [ ] The command's help names the unit of an amount for each kind. A server test's amount counts tens of requests, so an amount of 20 for a test with 20 requests is ten times too loose.
- [ ] The test bar describes the four steps in a few lines, and its text on level budgets points to the command.
