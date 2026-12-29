# 02: Report and Log a Check

Status: ready-for-agent
Blocked by: 01 — Check a Change's Lines
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: the spec settles the design, and tests with a fake repo command check the whole result. It changes no landing hook and has no second lane.
Spec: `docs-internal/specs/mutation-check/spec.md` (Q4, Q6, Q7, Q10, "Two parts", "Time limit", "Log")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly and stages by name. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

Start only when the stop gate of ticket 01 passed, or when the spec has the user's new choice.

One shared command that a session runs with no lists. It finds the changed lines, starts the repo's own command, prints numbered findings and writes one log line. In this ticket it runs on the main PC only, with `--local`. Without that flag it prints "not run", because the server part is ticket 03.

- In a ticket worktree, the changed lines are those since the merge base. On the main checkout they are the session's uncommitted edits, plus `--files`, found the way the gate runner finds them.
- It knows nothing about TypeScript or Stryker. A repo joins with a `mutationCheck` entry in its ticket config.
- The findings are stored in the ticket's state folder, with numbers that never change (spec, "Answers"). Ticket 04 reads them.
- `mutation_runner.py` in the hooks folder is the hooks' own test tool. Give the new file another name.
- The last step adds Formamorph's `mutationCheck` entry, once ticket 01 is on main.

## Acceptance criteria

- [ ] A run in a temp repo with a fake command prints each finding with its number, line, fault and the tests that ran. It exits 0 and writes one log line.
- [ ] Lines that no test reaches print as one finding per file.
- [ ] The report names every line that was not checked, with the cause.
- [ ] After 10 minutes the command and its child processes end, the finished results print, and the rest is listed as "out of time".
- [ ] A second run after lines moved keeps the number of each old finding and gives new findings the next numbers.
- [ ] Each "not run" cause that applies on the PC prints its cause, is logged and exits 0. A repo without an entry says that it has no check, and logs nothing.
- [ ] The log line has every field in the spec that this ticket can know, and no path and no code.
- [ ] A session on the main checkout checks only its own edits.
- [ ] One real run on a past Formamorph commit gives the same findings as ticket 01's command alone. Its time is in the Landed section.

For you: run it on your next quick fix with `--local`, and say if the report is easy to read.
