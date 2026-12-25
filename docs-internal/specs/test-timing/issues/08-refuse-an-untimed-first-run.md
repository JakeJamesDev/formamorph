# 08: Refuse an Untimed First Run

Status: ready-for-human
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

- [x] A command that names a new test file with no expectation is refused, and the message holds the exact command to run. Proof: `test_refuses_each_way_to_run_a_new_file_and_gives_the_command`.
- [x] A folder run, a full suite, a gate and the timing command all pass. Proof: `test_a_folder_a_suite_a_gate_and_the_timing_command_pass`.
- [x] After the first check, any command may run the file. Proof: `test_a_record_entry_opens_the_file_to_any_command`, `test_one_call_of_the_timing_command_opens_the_file_even_when_the_run_fails`.
- [x] A test file that exists on the main branch passes, and so does any file in a repo that has not joined. Proof: `test_a_file_on_main_and_a_repo_that_has_not_joined_pass`.
- [x] A command that names two files, one of them new, is refused for the new one only. Proof: `test_of_two_files_only_the_new_one_is_refused`.
- [x] Another session's new file in a shared checkout never blocks a command that does not name it. Proof: `test_another_new_file_never_blocks_a_command_that_does_not_name_it`.
- [x] The command's help names the unit of an amount for each kind. A server test's amount counts tens of requests, so an amount of 20 for a test with 20 requests is ten times too loose. Proof: `test_the_help_names_the_unit_of_each_kind`.
- [x] The test bar describes the four steps in a few lines, and its text on level budgets points to the command. Proof: `skills/test-bar/SKILL.md` "Time each test file"; the user approved the wording.

## Landed

`07b4bd7` in `~/.claude`: `hooks/timing_guard.py`, called by `gate-guard.py`, so `settings.json` is unchanged.

The wording in `rules/tests.md` and the test bar landed in `0bd807d`.

**Proof**

- The tests are in `UntimedRunTests` (`hooks/test_guards.py`).
- `hooks/verify_timing_guard.py`: 27 of 27 returned bugs fail their test (90.7 s).
- Full hook suite: 627 tests, 1020 s wall, 5 failed under load in `test_prepare`, `test_landing` and `test_memory_lint`. Those 5 passed alone (36.6 s).
- The hook takes 0.3 to 0.8 s on the formamorph checkout.

**Choices, confirmed by the spec session**

- It passes on a machine other than main PC, and for a command sent over `ssh`.
- It has no override. One call of the timing command opens a file, even when its run fails.
- It fails open on an unreadable record or an error in its own code.
- Only `.test.` names count. The pattern is per repo in `timing_repos.py`.

**What gets through**

- A run through the PowerShell tool: the hook entry covers Bash only.
- A path in a loop variable, `$(...)`, a glob, or a variable set in an earlier command.
- A script that a heredoc feeds to a shell, or a script that starts Vitest itself.
- `npm --prefix <dir> test`.
