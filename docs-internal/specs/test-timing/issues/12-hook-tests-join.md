# 12: Hook Tests Join

Status: done
Blocked by: 11
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: a new parser and repo entry, with ticket 11 as the example.
Spec: `docs-internal/specs/test-timing/spec.md` (Runners; Q14, Q22)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and then writes this ticket's `Status:` and `## Landed` here.

The timing command works on one Python test module in `~/.claude`. The module runs on one worker in verbose mode, so that tests under 1 ms are listed and the module does not compete with itself.

## Acceptance criteria

- [x] One hook test module goes through all four steps.
  - In a temporary repo, `test_mutation_runner` got a slow case: expected, over, explained, and stamped after the fix. The new `test_timing_unittest` was stamped in the real checkout.
- [x] Every test of the module is in the result, those under 1 ms included.
  - `test_every_test_is_listed_with_its_state_those_under_1_ms_included`. The real record of `test_timing_unittest` holds 6 of 6 tests, one at 0.6 ms.
- [x] A 2 s delay in a test is over on its first green run. A 2 s once-per-class setup shows as setup.
  - New module: test 2,000 ms over, setup 2,000 ms over, top-level wait 2,001 ms over (startup). Slow case in an old module: 2,000 ms over.
- [x] The hook refuses a first direct run of a new test module.
  - The live hook refused `python -m unittest test_timing_unittest`. Also `UntimedPythonRunTests`.
- [x] The normal hook test run still splits its work over several workers.
  - 4 workers, 168 + 168 + 168 + 169 tests, all OK.
- [x] The table of sampled modules, their times and the limits is in `## Landed`, and the user has approved the limits.
  - The tables below. The user approved the limits on 2026-12-26.

## Landed

`5e8210d` in `~/.claude`: Time Hook Test Modules.

**Limits** (ms; "later / first" test in a file; setup limit = first-test limit)

| Kind | Work | Files, tests | Expected | Limit | Startup limit | Sample max: test / first / startup / setup | Over in the sample: tests, files |
|---|---|---|---|---|---|---|---|
| logic | starts no process | 2, 43 | 12 / 30 | 100 / 200 | 500 | 140 / 82 / 46 / 2 | 2, 1 |
| process (amount: tens of child processes) | starts git, Python or a hook | 11, 340 | 350 / 490 | 1,500 / 1,900 | 500 | 9,339 / 1,736 / 133 / 1,924 | 16, 6 |
| flow | runs a gate lane or a ticket flow | 5, 266 | 3,000 / 4,000 | 10,000 / 10,000 | 500 | 15,250 / 4,206 / 80 / 424 | 4, 2 |

**Sample** (fastest run; test time in s)

| Kind | Module (tests, s) |
|---|---|
| logic | `test_mutation_runner` (10, 0.1), `test_ticket_workflow` (33, 1.0) |
| process | `test_ledger` (8, 2.4), `test_ticket_audit` (8, 1.1), `test_timing_dotnet` (11, 6.9), `test_subagent_guard` (10, 4.2), `test_implement_protocol` (16, 5.4), `test_gate_times` (19, 7.6), `test_cross_repo` (11, 13), `test_worktree_entry` (31, 28), `test_time_test` (98, 33), `test_memory_lint` (44, 31), `test_guards` (84, 45) |
| flow | `test_gate_lane_stall` (3, 16), `test_gate_lane` (45, 200), `test_target_branch` (19, 28), `test_prepare` (127, 320), `test_landing` (72, 298) |

- Every module ran alone at least twice on the main PC, and none stayed busy.

**How it works**

- `hooks/unittest_timing.py` runs one module on one process in verbose mode. It records each test's time directly, so it does not parse `--durations` output. `parse_unittest` in `hooks/timing_repos.py` reads it.
- A class or module setup is in no test's time, so it is setup. A top-level wait is startup.
- The hook reads `python`, `py`, `pytest`, `coverage run`, `-m unittest`, `discover -p <file>` and `run_tests.py <module>`. A suite or folder run passes.
- The hook now finds a file that a command writes before a `cd`. This also covers Vitest.

**Proof**

- `verify_timing_unittest.py`: 11 of 11 returned bugs fail their test (14 s).
- `verify_timing_guard.py`: all returned bugs fail their test (190 s).
- `verify_timing_dotnet.py`: 18 of 18 (22 s). `verify_time_test.py`: passed (77 s).
- Full hook suite: 673 tests in 311 s on 4 workers, no failure.

**Known gaps**

- A 2 s setup is not over in a `flow` file, because healthy tests there take up to 10 s. The command prints the setup apart.
- `test_guards` is over on setup (1,924 ms against 1,900). It is on main, so it opens no miss.
- The hook reads Bash commands only, as before.
- A `SkipTest` raised in `setUpClass` leaves that class's tests out of the result.

