# 03: Main Check Before Each Gate

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It changes the landing hooks. A mistake in when prepare rebases, restarts or folds the changelog can break every landing, and this repo's gates do not run the hook tests.

## What to build

Prepare looks at the main branch before it starts each gate, and starts again by itself when a move can change a verdict (Q22, Q18). Today it reads main once and refuses after all gates.

- Before each gate, prepare reads main again.
- A move on inert paths only, or a move the move probe clears, changes nothing here: the landing step handles both as today.
- Any other move: prepare rebases the ticket's commit onto the new main and starts the gate list again from the first gate. It keeps the lock.
- A restart reads the unit's state again, so the folded changelog fragments and the carried spec text are current. The landed commit is the one a fresh prepare on the new main would make.
- A rebase conflict at a restart stops as a conflict does today.
- After 3 restarts, the next move that needs one refuses with `main moved`.
- Prepare prints one line per restart with the commit count and the new main.
- Prepare kills no running gate. A move during a gate is seen before the next gate, or at the landing step after the last one.
- The run log line gains the seconds from the lock to the first move and the restart count.
- The workflow doc's prepare section and the run log table describe the restart.

**Where the code lives.** The prepare command, the gate runner, the landing, their tests, the mutation lists and the workflow doc are in the global hooks folder, `~/.claude/hooks`, which is its own git repository. This ticket is claimed and landed here.

- Edit and test the hook files in place. Run the hook tests by file path.
- Do not commit in the hooks repository. List each changed hook file in the `## Landed` section. The spec session commits them there after the landing message.
- If a write to the hooks folder is refused, stop and tell the spec session.
- Other tickets land through these hooks while you work. Keep the hook files working after every save: finish and test a change in one step, and never leave a half-written function on disk.

## Acceptance criteria

- [x] Main moves before the second gate by a commit that reaches the ticket's files: prepare restarts, prints the restart line, and lands on the new main. `test_reached_move_before_the_second_gate_restarts_and_lands_on_the_new_main` (probe says it reaches); `test_a_fourth_move_that_needs_a_restart_refuses_main_moved` (no probe configured).
- [x] A move on inert paths and a probe-cleared move cause no restart, and the landing output is the same as before the change. `test_inert_move_before_a_gate_starts_no_restart` and `test_cleared_move_before_a_gate_starts_no_restart_and_is_probed_once_per_main_commit`: no restart line, the same `Rebased over ...` landing lines, the probe line printed once, and the gates after the check ran on the old main.
- [x] A fourth move that needs a restart refuses with `main moved`. `test_a_fourth_move_that_needs_a_restart_refuses_main_moved`.
- [x] A restart after the changelog fold lands the entry once, and the landed commit equals the one a fresh prepare on the same main makes (same tree). `test_a_restart_after_the_fold_lands_the_entry_once_as_a_fresh_prepare_would` compares the landed tree with a fresh prepare's tree on the same main.
- [x] A restart whose rebase conflicts stops with today's conflict output and frees the lock. `test_a_restart_whose_rebase_conflicts_stops_as_a_conflict_does_and_frees_the_lock`.
- [x] No gate process is ended by prepare (the test's gate records that it ran to its end). The moving gate in the first test writes `ended` at its end; both runs of it recorded it.
- [x] With no move, the output and the landed commit are the same as before the change. The existing 102 prepare tests pass unchanged; `test_run_log_names_each_kind` pins a landed line with no `firstMove`.
- [x] The run log line carries the move time and the restart count. `restarts` (0 included) and `firstMove` (Q42); the first test checks the reflog time, `test_a_move_after_a_red_gate_starts_no_restart` and `test_a_move_seen_first_at_the_landing_dates_it_without_a_reflog` check the seen-time fallback.
- [x] The workflow doc describes the restart and its limit. Prepare step 5, two refusal rows, the `restarts`, `firstMove` and `restart` fields.
- [x] The hook tests pass, and the run time of each test file is stated in the `## Landed` section.
- [x] The mutation list has an entry for each new rule, and each entry goes red. 28 new entries and 4 updated ones in `verify_prepare.py`; all 32 ran and were killed.
- [x] The `## Landed` section lists every changed file in the hooks folder.

## Landed

**Hooks folder files changed** (not committed there; the spec session commits them):

- `~/.claude/hooks/ticket-prepare.py`: the check before each gate, the restart loop and its limit, `firstMove` and `restarts`.
- `~/.claude/hooks/ticket_gates.py`: the `before_gate` hook in `run_gates`; the flaky list ignores entries a restart abandoned.
- `~/.claude/hooks/test_prepare.py`: 11 new tests, two restart cases in the flaky unit test, and `assert_run` expects `restarts` on a prepare line.
- `~/.claude/hooks/verify_prepare.py`: 28 new mutations, and 4 entries that follow changed lines.
- `~/.claude/hooks/implement-workflow.md`: prepare step 5, the refusal table, the run log table.

**Test run times** (2026-12-07, after the review fold-ins):

| File | Tests | Time |
|---|---|---|
| `test_prepare.py` | 113 | 531 s |
| `test_landing.py` | 40 | 255 s |
| `test_target_branch.py` | 19 | 45 s |
| `test_worktree_entry.py` | 23 | 24 s |
| `test_cross_repo.py` | 11 | 22 s |

The 32 new and changed mutations ran through a filtered copy of the mutation loop in 290 s. The full `verify_prepare.py` (all entries plus the traced suite) did not run. The first restart test sleeps 4 s on purpose, so the reflog time and the seen time differ by more than the clock's one-second step.

**Not verified**

- The full `verify_prepare.py` run with coverage. Only the new and changed entries ran.
- The held-file case (a cleared move that cannot step back) runs on Windows only.

**For you**

- A move that the check cannot replay in the worktree (a git failure that is not a conflict) is left to the landing, which refuses `main moved` as before. The spec does not cover it.
- `ticket_landing.rebase_prepared` has the same blind spot `step_back` fixes here: `read-tree -u` exits 0 when a held file cannot be removed. Not changed in this ticket.
