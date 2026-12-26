# 11: StandAndFight Joins

Status: done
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

- [x] One rules test class and one Godot test class each go through all four steps.
  - In the real checkout, `HexLineTest` (logic) and `AimLineTest` (scene) were stamped, and the checkout stayed unchanged. In a temporary clone, both kinds went over, showed the cause, and were stamped after the fix.
- [x] "Solo" is checked: every test of the class ran and no other test did. A partial run gives no verdict.
  - `test_a_run_that_is_not_the_classes_alone_and_whole_has_no_result`, `test_the_filter_ends_at_the_class_and_the_path_picks_the_project`.
- [x] An arithmetic test with a 2 s delay is over on its first green run, in both test projects.
  - New file: 2,003 ms (rules) and 2,027 ms (Godot). Slow case added to an old file: 2,002 ms and 2,008 ms.
- [x] The time the build takes is not part of the result.
  - After a change in `Rules/`, `HexLineTest` rebuilt and was stamped with 654 ms startup and 59 ms of tests. The times come from the results file, which starts after the build.
- [x] The hook refuses a first direct run that filters to a new test class.
  - `UntimedDotnetRunTests`, and the real hook on the temporary clone for both projects.
- [x] The table of sampled classes, their times and the limits is in `## Landed`, and the user has approved the limits.
  - The table below. Approved on 2026-12-25, with the `scene` startup limit lowered to 5,600 the same day.

## Landed

`7e9bf0a` in `~/.claude`: Time StandAndFight Test Classes.

**Limits** (ms; "later / first" test in a file; setup limit = first-test limit)

| Kind | Work | Files, tests | Expected | Limit | Startup limit | Sample max: test / first / startup | Over in the sample: tests, files |
|---|---|---|---|---|---|---|---|
| logic | checks values without Godot | 43, 831 | 1 / 50 | 50 / 200 | 1,600 | 151 / 213 / 1,064 | 5, 5 |
| scene (amount: scene starts) | runs in Godot | 52, 520 | 51 / 516 | 400 / 1,200 | 5,600 | 1,021 / 1,502 / 5,732 | 6, 4, plus 1 on startup |
| fights | plays whole random or simulated fights | 6, 31 | 73 / 1,870 | 6,000 / 6,000 | 1,500 | 4,750 / 2,435 / 988 | 0, 0 |

**Sample**

- All 101 test files, each alone, in a temporary clone. This is also the full replay.
- 40 files ran again after ticket 10's hook suite ended. The fastest run of each file counts. 14 of those still had CPU at 30% or more, and 1 had 60% or more, from its own parallel work.
- Raw runs and scripts: the spec session's shared notes folder, `t11-sample/`.

**How it works**

- `hooks/dotnet_timing.py` runs the test classes of one file with a `.trx` results file. `parse_dotnet` in `hooks/timing_repos.py` reads it.
- A once-per-file setup (xunit fixture, gdUnit4 `[Before]`) is in no test's time on either runner, so it counts as startup. A planted 2 s setup was over on both: 2,771 ms (rules) and 6,901 ms (Godot).

**Proof**

- `verify_timing_guard.py`: 42 of 42 returned bugs fail their test (86 s).
- `verify_timing_dotnet.py`: 18 of 18 (14 s).
- Full hook suite: 662 tests in 338 s, 1 failure: the shipped-repo list lacked StandAndFight. The row is added; `test_time_test` and `test_timing_dotnet` then passed (13 s). The full suite did not run again.

**Known gaps**

- `fights` tests use every core, so a slow one usually reads "not settled", not "over".
- What runs once after the last test is not timed.
- A gate does not list StandAndFight's new tests that have no solo check. That was not in this ticket.
- A filter that names only a method passes the hook.
