# 04: Spec Carry Restore

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It changes the landing hooks and the spec carry. A mistake drops or doubles the spec session's pending rulings, and this repo's gates do not run the hook tests.

## What to build

A spec file the ticket never edited cannot stop the ticket's rebase (Q27). Today the worktree starts with a copy of the spec session's pending edits, and a newer version on main conflicts with that copy. Seven of eight traced spec-file conflicts were of this kind.

- At prepare, a spec file is carried only when every change to it on the branch came from the entry carry.
- Prepare puts each carried-only file back to its text on the base and resets the kept text for that file to match. The carry after the rebase then brings in the current pending edits.
- A file the ticket also edited stays as it is and can stop on a conflict, as today. A ticket's own edit is never dropped.
- The landing merges the main checkout's pending spec edits against the kept text, so it must see the reset. A later pending edit lands once, with no loss and no duplicate.
- The run log line gains the count of spec files given back.
- The workflow doc's entry and prepare sections describe the rule.

**Where the code lives.** The prepare command, the spec carry, the worktree setup, the landing, their tests, the mutation lists and the workflow doc are in the global hooks folder, `~/.claude/hooks`, which is its own git repository. This ticket is claimed and landed here.

- Edit and test the hook files in place. Run the hook tests by file path.
- Do not commit in the hooks repository. List each changed hook file in the `## Landed` section. The spec session commits them there after the landing message.
- If a write to the hooks folder is refused, stop and tell the spec session.
- Other tickets land through these hooks while you work. Keep the hook files working after every save: finish and test a change in one step, and never leave a half-written function on disk.

## Acceptance criteria

- [x] A carried-only spec file that main changed on the same lines causes no conflict, and the pending edit lands once. `test_a_carried_only_spec_file_main_rewrote_is_given_back_and_its_pending_edit_lands_once`; across a restart: `test_a_restart_gives_the_carried_file_back_again_and_the_pending_edit_lands_once`; on the pre-lock conflict path: `test_a_conflict_after_a_give_back_names_the_files_given_back`.
- [x] A spec file the ticket edited keeps the ticket's edit in the landed commit. `test_a_spec_file_the_ticket_edited_in_its_own_commit_keeps_the_edit_beside_mains_change`.
- [x] A spec file the ticket edited on lines main also changed still stops on a conflict. `test_a_spec_file_the_ticket_edited_on_lines_main_changed_stops_on_a_conflict`.
- [x] After the landing, a pending spec edit made after the carry is still uncommitted in the main checkout, whole and not doubled. the later edit in `test_a_carried_only_spec_file_main_rewrote_is_given_back_and_its_pending_edit_lands_once`.
- [x] A ticket that amended its own work into the entry carry commit is treated by file content, not by commit: its edited files are kept. `test_a_spec_file_the_ticket_amended_into_the_carry_commit_keeps_the_tickets_edit`.
- [x] The run log line carries the count of files given back. `specGivenBack`, asserted in the give-back tests and in `assert_run` for every prepare line.
- [x] The workflow doc describes the rule. the entry table row and prepare step 1 in `implement-workflow.md`, plus the `specGivenBack` run log row.
- [x] The hook tests pass, and the run time of each test file is stated in the `## Landed` section. times below.
- [x] The mutation list has an entry for each new rule, and each entry goes red. `verify_prepare.py` (9 new entries) and `verify_landing.py` both exit 0.
- [x] The `## Landed` section lists every changed file in the hooks folder. below.

## Landed

**Changed hook files** (uncommitted in `~/.claude`, for the spec session to commit):
- `hooks/spec_carry.py`: `carried_only`, `to_give_back`, `give_back` (drops the kept text before the checkout), `forget`.
- `hooks/ticket-prepare.py`: `give_back_and_rebase` before each squash (first pass, pre-lock conflict path, each restart); the conflict watch leaves carried-only files out of its index; `specGivenBack`; the conflict line.
- `hooks/test_prepare.py`: 7 give-back tests; `assert_run` expects `specGivenBack`; `once_mover` writes pending edits after its commit.
- `hooks/verify_prepare.py`: 9 new mutations; 2 anchors moved to the new restart line.
- `hooks/test_landing.py`: 2 tests where the ticket edited the spec file, so the kept text still matters.
- `hooks/verify_landing.py`: 2 mutations repointed to those tests; the `prepare carries the pending spec edits` anchor fixed (stale since ticket 03 moved the code to 4-space indent).
- `hooks/implement-workflow.md`: entry row, prepare step 1 (steps renumbered), conflict line, `specGivenBack` row.

**Test run times** (each file run alone):
- `test_prepare.py`: 113 tests in 491 s before the new tests; 120 tests in 684 s under trace in `verify_prepare.py` (2050 s with its 213 mutation runs).
- `test_landing.py`: 40 tests in 258 s; 42 tests in 265 s under trace in `verify_landing.py` (726 s with its 61 mutation runs).
- `test_worktree_entry.py`: 23 tests in 24 s.
- `test_target_branch.py`: 19 tests in 51 s.
- The suites are slow per test (about 4 s each, from git process starts in temp repos), with no gap between the suite total and the sum of its tests.

**Scope notes:**
- Per Q48, a main move seen only at the landing (`land_moved`'s replay) is not covered: a spec conflict there still refuses with `main-moved`, and the next prepare gives the file back.
- A spec file the ticket edited next to a line the pending edit changes still conflicts at the take, as before; the edit then stays pending in the main checkout.

**Not verified:** none.

**For you:** none.
