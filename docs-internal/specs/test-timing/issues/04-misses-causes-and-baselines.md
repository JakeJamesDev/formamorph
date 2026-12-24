# 04: Misses, Causes and Baselines

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: the rules are settled in the spec, and recorded runs test each one.
Spec: `docs-internal/specs/test-timing/spec.md` (Causes; Watching for slowdowns; Q7, Q8, Q9, Q12, Q20)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and then writes this ticket's `Status:` and `## Landed` here.

A miss stays open until it has a cause, and a baseline holds still. A session can list open misses, close one, correct an expectation, raise a baseline, and give single tests in a file their own expectation.

## Acceptance criteria

- [x] An "over" verdict opens a miss for a new test, in a new file or an old one. It closes when a later run is inside the limit, or when the expectation is corrected with a reason. A test that was on main at the file's first solo run prints as over and opens none.
  - Real run below, and `test_an_over_verdict_opens_a_miss_that_a_run_inside_the_limit_closes`, `test_a_new_test_in_an_old_file_opens_a_miss`, `test_a_test_that_was_on_main_is_over_and_opens_no_miss`, `test_a_corrected_expectation_closes_the_miss_and_keeps_the_first`
- [x] A solo run at 2× and 0.5 s over the baseline opens a miss. A run that is over only one of the two does not.
  - `test_a_run_needs_both_twice_and_half_a_second_over_the_baseline`, `test_setup_and_the_recorded_tests_together_are_compared_too`
- [x] A slow drift over many runs opens a miss.
  - `test_a_slow_drift_opens_a_miss`. Formamorph's 5-run check was not run on the same numbers; each step is under 2× the one before.
- [x] A faster run lowers the baseline by itself.
  - `test_the_baseline_falls_and_never_rises`
- [x] To raise a baseline, the session names the new work, and the command shows the test file's diff since the stamp. With no diff it refuses, unless a flag records the user's yes.
  - `test_a_raise_shows_the_files_change_since_the_stamp`, `test_a_raise_without_a_change_needs_the_users_yes`, `test_an_edit_after_the_slower_run_frees_no_raise`
- [x] A machine cause closes a miss only after a later run meets the number.
  - `test_a_machine_or_code_cause_closes_only_after_a_run_meets_the_number`
- [x] A corrected expectation keeps the first one beside it. The list of corrections groups them by kind.
  - `test_a_corrected_expectation_closes_the_miss_and_keeps_the_first`, `test_corrections_are_grouped_by_the_first_kind`
- [x] One test in a file can have its own kind, amount and reason, and the other tests keep the file's limit.
  - `test_one_test_has_its_own_kind_and_the_others_keep_the_files`, `test_a_named_reason_removes_the_limit_of_a_logic_test`
- [x] A file over 10 s alone is flagged on its first solo run.
  - `test_a_new_file_over_ten_seconds_opens_a_miss_on_its_first_run`, `test_a_file_on_main_over_ten_seconds_is_flagged_without_a_miss`
- [x] Every command that prints a verdict also prints the count of open misses in the repo, when there are any.
  - `test_every_verdict_counts_the_open_misses`

## Landed

`e0c3b1e` in `~/.claude`: Keep a Timing Miss Open Until It Has a Cause.

**Commands added**

| Command | Effect |
|---|---|
| `<file> --test NAME KIND[:N] REASON` | One test gets its own work |
| `<file> --kind KIND --reason TEXT` | Corrects an expectation after a green run |
| `<file> --cause machine\|code --reason TEXT` | Records a cause; the miss stays open |
| `<file> --cause expectation --reason TEXT` | Closes a miss over 10 s |
| `<old path> --cause removed --reason TEXT` | Closes the miss of a file that is gone |
| `<file> --raise --reason TEXT [--user-yes]` | Raises the baseline to the slower run |
| `--misses`, `--corrections` | Lists them for the repo |

**A real miss, opened and closed**

`src/components/setup/SetupWindow.test.tsx`, unchanged, in a private clone whose `main` is from before the file existed. The clone is in the Recycle Bin, so the real record holds nothing from this run.

```
... logic, ... limit 50 ms (first 100, setup 100) ... over: 3 tests 583 ms, setup 1 ms, startup 956 ms. 1 open miss in this repo (--misses)
  the setup window > ignores a click on its buttons for the guard time after each step opens: 542 ms, limit 100 ms
  Fastest of 3 runs; CPU 42%, 35%, 57%
  Miss opened: over the limit: the setup window > ignores a click on its buttons for the guard time after each step opens
```

With `--kind component --reason "renders the setup dialog and its buttons in jsdom"`:

```
... component, ... limit 300 ms (first 700, setup 700) ... stamped (run 3 of 3): 3 tests 711 ms, setup 1 ms, startup 980 ms
  Miss closed (expectation): over the limit: the setup window > ignores a click on its buttons for the guard time after each step opens
```

**Checks**

- `hooks/run_tests.py test_time_test`: 80 tests green in 11 s on 4 workers, 42 s summed.
- `hooks/verify_time_test.py`: 98 planted bugs, each caught by its named test. The last run took 61 s and skipped the unchanged ones. One run at 95% CPU from other work took 230 s. Coverage is 527 of 537 lines in `time_test.py` and 92 of 93 in `timing_misses.py`; the missed lines are error messages.
- One reviewer read the diff. Its defects are fixed, with a test each. No second review followed.

**Rulings made during the build** (all in the spec)

- A test on main at the file's first solo run prints as over and opens no miss.
- A heavy logic test keeps its kind; its reason removes its limit.
- A miss on a removed file closes with its own cause, `removed`.

**For the next tickets**

- **Record.** New keys are in the docstring of `hooks/time_test.py`. The rules for a miss are in `hooks/timing_misses.py`.
- **Verdicts.** There are five now: `slower` joins the four.
- **A test left out of a run** keeps its baseline, so it cannot come back slower unseen. Its miss closes while it is out and reopens when it returns.
- **Ticket 05.** The machine was at 100% CPU for part of this session, and every over-limit run was "not settled".
- **Ticket 07.** A file kind restated before the first green run is not in `--corrections`; only `first` keeps it.
