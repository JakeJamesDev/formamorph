# 10: Gates Against Their Own Past

Status: done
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

- [x] A fixed-scope gate at 2× and 5 s over its baseline, twice in a row, opens a miss. Once does not. Proof: `test_one_slow_run_opens_nothing_and_two_in_a_row_open_a_miss`, `test_a_run_needs_both_twice_and_five_seconds_over`.
- [x] The usual time prints before such a gate starts. Proof: `test_the_usual_time_of_the_last_twenty_runs_prints_before_the_gate`; a real typecheck printed `(usual 7.3s)`.
- [x] Red runs, other machines and gates that select their tests are left out of the comparison. Proof: `test_red_short_and_other_machine_runs_are_left_out`, `test_a_gate_on_the_server_or_another_machine_is_not_compared`; only marked gates are compared.
- [x] Lock wait is never part of the compared time, and it prints apart. Proof: `test_lock_wait_prints_apart_and_is_not_compared`.
- [x] A gate miss can be listed and closed with the timing command, like a file miss. Proof: `test_a_gate_miss_is_listed_given_a_cause_and_closed_by_a_met_run`, `test_a_raise_needs_the_users_yes`.
- [x] After a test gate, the new test files with no solo check are named, up to a cap. Proof: `test_new_test_files_with_no_solo_check_are_named`, `test_the_names_are_capped_and_a_cut_note_is_counted`.
- [x] A repo with no marked gate prints what it prints today. Proof: `test_a_repo_with_no_marked_gate_prints_what_it_printed`.
- [x] A replay over the logged runs is reported in `## Landed`, beside the spec's 5 of 475 and 2 of 276. Proof: see Landed.
- [x] A new test file whose solo runs were all "not settled" is listed as unchecked, until a run settles it. Proof: `test_new_test_files_with_no_solo_check_are_named` (`unsettled` is listed, `stamped` is not).

## Landed

`6482db0` in `~/.claude`.

The baseline is the lowest counted run, kept in the timing record. Green runs under 1 s do not count, so a skipped build stays out. `fixedScopeGates` in `formamorph/.claude/ticket-worktrees.json` (untracked) marks typecheck and the build gate.

Replay of the landed rule over the logged main-PC runs:

| Gate | Up to 2026-12-23 18:00 UTC | All runs to 2026-12-25 | Spec |
|---|---|---|---|
| Typecheck | 5 misses in 469 counted runs | 7 in 592 | 5 of 475 |
| Build | 2 misses in 262 counted runs | 3 in 366 | 2 of 276 |

The counts of runs differ because the replay leaves out red runs and runs under 1 s.

`verify_gate_times.py` puts 35 bugs back, and each one fails its named test. The full hook suite ran once: 657 tests in 367 s, 1 failure. The failure is `test_dotnet_times_one_class_of_a_real_project`, from ticket 11's uncommitted work: its fixture does not compile.
