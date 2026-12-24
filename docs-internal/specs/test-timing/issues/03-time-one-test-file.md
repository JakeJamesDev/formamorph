# 03: Time One Test File

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: high, because of concurrency: parallel sessions write one record at the same moment, and a lost entry shows in no gate.
Spec: `docs-internal/specs/test-timing/spec.md` (The command; Kinds and starting limits; The record; Q1 to Q5, Q10, Q15 to Q17, Q20)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and then writes this ticket's `Status:` and `## Landed` here.

A session names a formamorph test file and its kind of work. The command prints the expected time and the limit, runs that file alone, and gives one of four verdicts: stamped, over, not settled, or no verdict for a red run.

It is the first full path through the workflow: expectation, one Vitest run, comparison and record. An "over" verdict only prints here; ticket 04 makes it a miss that stays open. The starting limits are the table in the spec. "Not settled" starts at 60% CPU use, sampled during the run, and ticket 05 corrects it.

This ticket owns three shared shapes that later tickets build on: the record file, the per-repo entry (run command, parser, limits), and the parser's result (each test's name, state and time, the file total, and startup time when the runner knows it).

## Acceptance criteria

- [x] The expected time and the limit print, and are recorded, before the runner starts.
  - The numbers print and are in the record when the stand-in runner starts. `test_expectation_is_printed_and_recorded_before_the_run`
- [x] An arithmetic test with a 2 s delay is over on its first green run. Without the delay it is stamped with one line of output.
  - Real run below, and `test_an_arithmetic_test_with_a_two_second_delay_is_over_on_its_first_green_run`, `test_a_healthy_file_is_stamped_in_one_line`
- [x] A file over its limit runs up to two more times and the fastest run counts. A run that is slow once and fast on the repeat is stamped.
  - `test_a_slow_run_then_a_fast_one_is_stamped`, `test_the_fastest_run_counts_when_all_are_over`
- [x] A file that stays over on a busy machine is "not settled" and is not stamped.
  - Real run below at 86% CPU, and `test_over_needs_a_quiet_repeat`. The CPU number was within the same 83 to 91% range as the Windows counter.
- [x] A red run gives no verdict and keeps the expectation for the first green run.
  - Real red run, and `test_a_red_run_gives_no_verdict_and_keeps_the_expectation`, `test_a_red_repeat_gives_no_verdict`
- [x] The first test of a file has its own allowance. A slow second test is still over.
  - `test_only_the_first_test_has_the_allowance`
- [x] The output shows tests, setup and startup apart. A 2 s once-per-file setup shows as setup and puts the file over.
  - Real run below, and `test_a_slow_setup_shows_as_setup_and_puts_the_file_over`. This covers `beforeAll`; see "Module-level work" below.
- [x] The kind, the amount and the limit print beside the result. An amount for pure logic is refused.
  - `test_an_amount_scales_the_numbers_but_not_the_first_tests_allowance`, `test_what_cannot_be_timed_is_refused_before_a_run`
- [x] A stated real wait covers the time that all tests together spend over their limits. A file with one 2 s wait and a second test that is 2 s slow is over.
  - `test_a_real_wait_covers_its_time_once_for_the_whole_file`
- [x] Two commands that end at the same moment both keep their entries. An unreadable record is reported and never stops the test run.
  - Four real processes write 80 entries at once: `test_writers_at_the_same_moment_all_keep_their_entries`. Unreadable, locked and held records: `test_an_unreadable_record_is_kept_aside_and_the_test_still_runs`, `test_a_record_another_program_keeps_open_is_left_alone`
- [x] The record is in the shared git folder, so a run in a ticket worktree and one in the main checkout use the same file.
  - `test_a_worktree_uses_the_main_checkouts_record`, and a real worktree of a private clone.
- [x] The timing reporter lives in `~/.claude` and is passed on the command line. No file in formamorph changes.
  - `test_vitest_reports_a_real_file_in_both_installed_versions`. `git status` in formamorph was the same before and after a real run.

## Landed

`8b2d12e` in `~/.claude`: Time One Test File Alone.

**Use:** `python ~/.claude/hooks/time_test.py <test file> --kind logic|script|scan|component|screen [--amount N] [--wait MS]`

**The three shared shapes**

| Shape | Where it is described |
|---|---|
| The record, `.git/test-timing-<machine>.json` | The docstring of `hooks/time_test.py` |
| The repo entry | The docstring of `hooks/timing_repos.py` |
| The parser's result | The same docstring |

**Real runs**

A healthy file, in the main checkout:

```
src/lib/entityMatch.test.ts: logic, expect 1 ms a test (first 6), limit 50 ms (first 100, setup 100) ... stamped: 96 tests 28 ms, setup 0 ms, startup 378 ms
```

A copy of it with one test slowed by 2 s, in a private clone that is gone now:

```
src/lib/entityMatchSlowed.test.ts: logic, expect 1 ms a test (first 6), limit 50 ms (first 100, setup 100) ... over: 96 tests 2,020 ms, setup 0 ms, startup 544 ms
  matchNames — single-word names (capital guard) > does not match a lowercase common-word occurrence: 2,000 ms, limit 50 ms
  Fastest of 3 runs; CPU 48%, 51%, 52%
```

The same copy while other sessions kept the machine busy:

```
src/lib/entityMatchSlowed.test.ts: ... not settled: 96 tests 2,025 ms, setup 3 ms, startup 450 ms
  Fastest of 3 runs; CPU 86%, 88%, 86%
```

New files with one arithmetic test, on a quiet machine, before the review fixes:

```
src/lib/zzTiming/delay.test.ts: ... over: 1 test 2,001 ms, setup 1 ms, startup 187 ms
src/lib/zzTiming/setup.test.ts: ... over: 1 test 1 ms, setup 2,002 ms, startup 162 ms
```

**Setup and the test count**

The gap between a file's total and its tests grows with the number of tests, by 0.006 to 0.029 ms a test. A file with 1,518 tests had 22 ms. The Vitest parser takes 0.02 ms a test out of the gap before the comparison.

| Tests | Gap before |
|---|---|
| 96 | 2.8 ms |
| 229 | 4.7 ms |
| 549 | 14.2 ms |
| 1,518 | 22.3 ms |
| 2,143 | 13.3 ms |

**Checks**

- `hooks/run_tests.py test_time_test`: 41 tests green in 9 s on 4 workers, 31 s summed.
- `hooks/verify_time_test.py`: 50 planted bugs, each caught by its named test, in 58 s. Two more in the reporter were caught by hand. Coverage is 274 of 279 lines in `time_test.py` and 38 of 39 in `timing_repos.py`.
- One reviewer read the diff. It found eight defects and several test gaps, and all of them are fixed. No second review followed.

**For the next tickets**

- **Module-level work.** A slow import or a top-level `await` counts as startup, not setup. Startup has no limit until ticket 05, so a 2 s top-level read is stamped today.
- **Busy machine.** 60% CPU was passed for most of this session, from other sessions' work. "Not settled" may be common until ticket 05 sets the number.
- **Baseline.** It already takes faster numbers and never slower ones. Each number falls by itself, so the parts can come from different runs. The 2x comparison is ticket 04's.
- **Clones.** A clone named `formamorph` that links to the real `node_modules` shares its Vitest cache, and Vitest clears it when the lockfile hash differs. Use a worktree with its own folder name for planted tests.
