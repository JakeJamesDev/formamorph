# 03: Conflict Check Before The Queue

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It changes the landing hooks. A mistake in when prepare squashes, rebases or leaves the queue can break every landing, and this repo's gates do not run the hook tests.

## What to build

Prepare reports a rebase conflict before it waits in the queue. Today it takes its turn first and rebases second, so a prepare that will stop on a conflict waits 5 to 15 minutes to learn it.

- Before prepare joins the queue, it checks whether the ticket's commits replay onto the current main without a conflict. The check changes nothing in the worktree.
- While prepare waits, it repeats the check each time main has moved.
- On a conflict, prepare leaves the queue and stops as it does today: the branch is squashed, the rebase stops on the conflicted files, and the output prints the same resolve steps. No gate runs.
- With no conflict the flow is unchanged. The lock still covers the final rebase, the gates and the landing.
- The workflow doc describes the new behavior in its prepare section.

**Where the code lives.** The prepare command, its tests, its mutation list and the workflow doc are in the global hooks folder, `~/.claude/hooks`, which is its own git repository. This ticket is claimed and landed here, and the landing commit holds only this ticket file.

- Edit and test the hook files in place. Run the hook tests by file path.
- Do not commit in the hooks repository. List each changed hook file in the `## Landed` section. The spec session commits them there after the landing message.
- If a write to the hooks folder is refused, stop and tell the spec session.

## Acceptance criteria

- [x] A prepare whose commits conflict with main stops before it joins the queue, with the conflict output prepare prints today. (`test_a_conflict_stops_before_the_queue` compares the whole output; the old and new prepare print the same text on one repo)
- [x] A prepare that waits behind another stops when that landing creates a conflict, and its queue entry is gone. (`test_a_landing_that_conflicts_stops_a_waiting_prepare_and_frees_its_place`; a live entry ahead keeps the waiter from its turn)
- [x] After a conflict stop, a later prepare in the queue takes its turn without waiting for the stopped one. (the same test: the next prepare lands)
- [x] With no conflict, prepare's output and the landed commit are the same as before the change. (old and new prepare ran on identical repos with pinned dates; a moved main, a folded changelog and an unmoved main each gave identical output and the same landed sha)
- [x] The check leaves the worktree, the index and the branch unchanged when it finds no conflict. (`test_a_check_without_a_conflict_leaves_the_worktree_the_index_and_the_branch_alone`, before and during the wait)
- [x] The final rebase, the gates and the landing still run under the lock. (`test_two_prepares_run_their_gates_one_after_the_other`; the mutation that drops the lock goes red)
- [x] The hook tests pass, and the run time is stated in the `## Landed` section. (times below)
- [x] The mutation list for prepare has an entry for the new check, and each entry goes red. (13 new entries; all 101 entries in the list went red)
- [x] The workflow doc's prepare section and its output table describe the early stop. (two paragraphs and three table rows in section 5 of `implement-workflow.md`)
- [x] The `## Landed` section lists every changed file in the hooks folder. (matches `git status` in the hooks repository)

## Landed

**Changed files in `~/.claude/hooks`** (uncommitted; the spec session commits them there):

- `ticket-prepare.py`: the check, and the early stop.
- `ticket_gates.py`: a callback on each poll of the wait. A run that leaves the queue without the lock now also starts a pending graph rebuild, so a stopped waiter cannot strand one.
- `ticket_landing.py`: the replay takes any head.
- `test_prepare.py`: 8 new tests.
- `verify_prepare.py`: 13 new entries, and the text of two old entries.
- `implement-workflow.md`: section 5.

**Hook test run times:** `test_prepare.py` 84 tests, 295.9 s (76 tests, 255.4 s before). `test_landing.py` 35 tests, 195.7 s. `test_target_branch.py` 19 tests, 49.0 s. `test_cross_repo.py` 11 tests, 22.1 s. `test_worktree_entry.py` 23 tests, 19.1 s. All green. `verify_prepare.py`: 101 mutations, 444.6 s.

**How the check works.** It builds the commit the squash would make, with the ready status and the restored changelog, through a throwaway index. It merges that commit with main in the object store. A check that cannot run says nothing, and the rebase under the lock decides.

**Not verified:** none.

**For you:** none.

**Seen, not fixed:** `verify_landing.py` stops at its entry `inert needs main ahead of the marker`. The text it mutates is not in `ticket_landing.py`, and was not there before this ticket, so the entries after it do not run.
