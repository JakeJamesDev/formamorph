# 02: Report and Log a Check

Status: done
Blocked by: 01 — Check a Change's Lines
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: the spec settles the design, and tests with a fake repo command check the whole result. It changes no landing hook and has no second lane.
Spec: `docs-internal/specs/mutation-check/spec.md` (Q4, Q6, Q7, Q10, "Two parts", "Time limit", "Log")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly and stages by name. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

The stop gate of ticket 01 did not pass, and the user then chose server-pc with 4 workers (spec, Q13). So this ticket can start.

One shared command that a session runs with no lists. It finds the changed lines, starts the repo's own command, prints numbered findings and writes one log line. In this ticket it runs on the main PC only, with `--local`. Without that flag it prints "not run", because the server part is ticket 03.

- In a ticket worktree, the changed lines are those since the merge base. On the main checkout they are the session's uncommitted edits, plus `--files`, found the way the gate runner finds them.
- It knows nothing about TypeScript or Stryker. A repo joins with a `mutationCheck` entry in its ticket config.
- The findings are stored in the ticket's state folder, with numbers that never change (spec, "Answers"). Ticket 04 reads them.
- `mutation_runner.py` in the hooks folder is the hooks' own test tool. Give the new file another name.
- The last step adds Formamorph's `mutationCheck` entry, once ticket 01 is on main.

## Acceptance criteria

- [x] A run in a temp repo with a fake command prints each finding with its number, line, fault and the tests that ran. It exits 0 and writes one log line. *Verified by test `a_finding_prints_with_its_number_line_fault_and_tests_and_one_log_line`.*
- [x] Lines that no test reaches print as one finding per file. *Verified by test `unreached_lines_make_one_finding_per_file`.*
- [x] The report names every line that was not checked, with the cause. *Verified by tests `every_line_not_checked_is_named_with_its_cause` and `a_failure_after_some_results_keeps_them_and_names_the_rest`. A line with no possible fault is a count per file (spec).*
- [x] After 10 minutes the command and its child processes end, the finished results print, and the rest is listed as "out of time". *Verified by test `the_limit_ends_the_command_and_its_children_and_keeps_finished_results` with a 3 s limit. No run reached the real 600 s.*
- [x] A second run after lines moved keeps the number of each old finding and gives new findings the next numbers. *Verified by tests `a_finding_keeps_its_number_after_lines_move` and `equal_lines_and_the_file_finding_keep_their_own_numbers`.*
- [x] Each "not run" cause that applies on the PC prints its cause, is logged and exits 0. A repo without an entry says that it has no check, and logs nothing. *Verified by tests for no `--local`, no changed line, a command with no result, a failing test, a tool error and a repo without an entry.*
- [x] The log line has every field in the spec that this ticket can know, and no path and no code. *Verified by the first test: the exact field set, and no path, code or test name in the line.*
- [x] A session on the main checkout checks only its own edits. *Verified by test `the_main_checkout_checks_only_this_sessions_edits_and_named_files`.*
- [x] One real run on a past Formamorph commit gives the same findings as ticket 01's command alone. The Landed section has its time, and names any finding that differs (spec, Q13). *Verified on 5e6fe0b3c: no finding differs. See Landed.*

For you: run it on your next quick fix with `--local`, and say if the report is easy to read.

## Landed

Commit `dcce82b` in `~/.claude`, not pushed. The command is `python ~/.claude/hooks/mutation_check.py --local [--files <paths>]`.

- Formamorph's `.claude/ticket-worktrees.json` now has `"mutationCheck": {"command": "node scripts/mutationCheck.mjs"}`. Git excludes that file.
- The findings are in `<git common dir>/ticket-worktrees/<slug>.mutation` (JSON). Its name has no `.json` suffix, or the sweep deletes it as a claim. A landing deletes it, so `ticket_worktree.py` changed too.
- A main-checkout run keeps its numbers under `loose-<session>.mutation`.
- The command gets its input on stdin and runs in the checkout. The top of `mutation_check.py` states the output lines.

### Real run (main PC, 4 workers, 5e6fe0b3c)

| Run | Time | Missed | Unreached lines | Caught |
|---|---|---|---|---|
| Ticket 01's command alone | 116.1 s | 5 | 2 | 22 |
| The runner | 114.6 s | 5 | 2 | 22 |

No finding differs. The run used a scratch clone: the commit's parent, plus ticket 01's scripts, plus the commit on a ticket branch.

Tests: the 17 new tests take 22 s. The nine suites that use `ticket_worktree.py` pass in 335 s on 4 workers. `verify_mutation_check.py` puts back 16 bugs, and each one fails its test.

### Not verified

- A run in a real Formamorph ticket worktree.
- A run that reaches the real 10-minute limit.
- The kill of a process tree on Linux.

### For you

- Run it on your next quick fix with `--local`, and say if the report is easy to read.
- **"Out of time" can list test and doc lines.** The command does not name the lines it will check, so the runner lists each changed line without a result, as the spec says. A fix is one more output line in Formamorph's command.
- A ticket branch that starts before `22898a345` has no script, so its check ends as a tool error.
