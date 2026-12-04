# 01: Gate Outcome Log

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It changes the gate runner that every prepare, landing and self-run goes through. A mistake there can turn a green run red or break the lock, and this repo's gates do not run the hook tests.

## What to build

The gate runner keeps one line per run in a file that stays. Today the only record of a gate run is the session transcript and a log that the next run overwrites, so the red rate of main-checkout runs is not known.

- Each run appends one JSON line to a file beside the gate lock.
- The line holds: the start time, the kind of run (main checkout, ticket self-run, prepare), the branch or the scope size, the seconds the run waited for the lock, each gate's command name with its seconds and result, the total seconds, and the exit.
- The line holds no file content and no absolute path.
- A write that fails prints one line. It does not change the run's result or its exit.
- The file is not rotated.
- The workflow doc says where the file is and what a line holds.

**Where the code lives.** The gate runner, the prepare command, their tests, their mutation lists and the workflow doc are in the global hooks folder, `~/.claude/hooks`, which is its own git repository. This ticket is claimed and landed here, and the landing commit holds only this ticket file.

- Edit and test the hook files in place. Run the hook tests by file path.
- Do not commit in the hooks repository. List each changed hook file in the `## Landed` section. The spec session commits them there after the landing message.
- If a write to the hooks folder is refused, stop and tell the spec session.

## Acceptance criteria

- [x] A green run, a red run and a run that waited for the lock each append one line with every field above. (`test_run_log_keeps_one_line_per_run_with_each_gate_and_the_exit`, `test_run_log_counts_the_wait_for_the_lock`)
- [x] A main-checkout run, a ticket self-run and a prepare each write their own kind. (`test_run_log_names_each_kind`; the real file holds a line of each kind)
- [x] A run whose log cannot be written ends with the same exit and the same output as before, plus one line that names the failed write. (`test_a_failed_log_write_changes_nothing_but_one_line`, all three kinds)
- [x] No line holds an absolute path or file content. A test reads a written line and checks it. (`test_run_log_holds_no_absolute_path_and_no_file_content`, `test_a_logged_command_keeps_the_last_part_of_an_absolute_path`)
- [x] Two runs that end at the same moment both keep their line whole. (`test_runs_that_end_at_the_same_moment_keep_their_lines_whole`, four processes with 200 lines each)
- [x] The hook tests pass, and the run time is stated in the `## Landed` section. (exit 0, times below)
- [x] The mutation list for the gate runner has an entry for each new behavior, and each entry goes red. (50 new entries; all 151 entries of `verify_prepare.py` killed)
- [x] The workflow doc names the file and its fields. ("The gate run log")
- [x] The `## Landed` section lists every changed file in the hooks folder, and shows one real line from a run on this machine. (below)

## Landed

**Changed files in the hooks folder** (`~/.claude/hooks`, not committed there):

- `ticket_gates.py`: the log line (`logged_run`, `append_line`, `gate_name`), and the wait and the gates in it.
- `ticket-prepare.py`: the `outcome` of a prepare and the recheck mark.
- `test_prepare.py`: the tests of the log.
- `verify_prepare.py`: 50 new entries. Six old entries follow the lines they name.
- `implement-workflow.md`: the section "The gate run log", with the fields and the outcomes.

**A real line** from this ticket's self-run, 2026-12-04 UTC, in `.git/ticket-worktrees/gate-runs.jsonl`:

```json
{"started": "2026-12-04T02:40:51Z", "kind": "self-run", "branch": "ticket/view-test-cost-01", "wait": 1691.4, "gates": [{"gate": "npm run typecheck", "seconds": 44.3, "exit": 0}, {"gate": "node scripts/changedLint.mjs {base}", "seconds": 0.2, "exit": 0}, {"gate": "node scripts/affectedTests.mjs {base} --project node", "seconds": 16.9, "exit": 0}], "total": 1752.8, "exit": 0}
```

**Run times** on a loaded machine: `test_prepare.py` 96 tests, 526 s under the coverage trace (an earlier plain run of 97 tests took 426 s); the 151 mutations 1,444 s; `test_landing.py` 35 tests, 245 s; `test_target_branch.py` 19 tests, 42 s; `test_cross_repo.py` 11 tests, 28 s. All exit 0. `test_guards.py` (43 tests, 42 s) ran before the review's changes.

**Choices within the rulings:**

- Ctrl+C is the one stop the process catches, as before this ticket. A handler for Ctrl+Break was built and removed: it made a stopped run wait for its current gate while it still held the lock.
- `started` and `total` count from the lock step, not from the process start.
- An `error` outcome can follow a landing, when an OS error comes after the fast-forward.
- A rooted one-letter switch in a gate command (`cmd /c`) loses its slash in the log. No gate in the two configs has one.

**Not verified**

- The POSIX paths of the append and the interrupt exit. This machine runs Windows only.

**Seen, not fixed:** `verify_landing.py` has two entries that name no line (`inert needs main ahead of the marker`, `in-progress claim kept`), and `verify_target_branch.py` has two (`claiming session recorded`, `target recorded`). Each list stops at its first one. They were stale before this ticket.

**For you**

- None.
