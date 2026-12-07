# 01: Run Log Fields

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It changes the gate runner that every landing uses and the test gate script that selects tests. A mistake can hide a red run, and this repo's gates do not run the hook tests.

## What to build

The gate run log records what an audit needs, so the next audit reads no transcript and no gate log.

- **Gate note.** A gate can hand the runner a small note for its entry in the run log line. The runner gives each gate a place to write it and reads it when the gate ends. A gate that writes none changes nothing.
- **Test gate.** It notes the failed test names (at most 20, plus the count), the selection reason or the narrowed counts as the gate prints them today, and each test that the timeout rerun turned green.
- **Lint gate.** It notes when it ran on every file.
- **Flaky list.** When a test fails in one run and passes in the next run of the same branch on the same tree, the runner appends the date, the branch and the test name to a list file beside the run log. The file is not in git. Nothing else reads a pass as a reason to skip a test: Test Sweep Q35 stands, and no failure gets a new rerun.
- A line still holds no file content and no absolute path.
- The run log section of the workflow doc lists the new fields.

This ticket owns the gate note. Ticket 03 adds prepare's own fields to the line, and ticket 02 reads all of them.

**Where the code lives.** The gate runner, its tests and the workflow doc are in the global hooks folder, `~/.claude/hooks`, which is its own git repository. This ticket is claimed and landed here.

- Edit and test the hook files in place. Run the hook tests by file path.
- Do not commit in the hooks repository. List each changed hook file in the `## Landed` section. The spec session commits them there after the landing message.
- If a write to the hooks folder is refused, stop and tell the spec session.
- Other tickets land through these hooks while you work. Keep the hook files working after every save: finish and test a change in one step, and never leave a half-written function on disk.

The test gate and the lint gate are scripts in this repository and change in the ticket worktree.

## Acceptance criteria

- [x] A red test run's log line names its failed tests; a run with more than 20 carries 20 names and the full count. `narrowedRerun.test.mjs` reads the real gate's note on a red run; `gateNote.test.mjs` checks the cap at 23 failures; `affectedTests.test.mjs` checks one note names the failures of both the selection call and the `--also` call (Q35). A real self-run line carried the note.
- [x] A full selection carries its reason, and a narrowed run carries its counts, in the same words the gate prints. `narrowedRerun.test.mjs`: the full run's note and the narrowed run's note equal their printed lines.
- [x] A test that the timeout rerun turned green is named in the line. `runTests.test.mjs` "reruns a forced timeout alone" and "names a test a rerun of the named-file call turned green" check `rerunGreen`; `gateNote.test.mjs` checks it reaches the note. The pass-through line in `affectedTests.mjs` is checked by reading only.
- [x] A lint run on every file is marked in the line; a changed-file run is not. `gateNote.test.mjs` "marks a run on every file" and "leaves no note for a changed-file run".
- [x] A gate that writes no note gives the same line as before the change. `assert_run` still pins each entry to `gate`, `seconds`, `exit`; the note tests check a plain gate beside a noted one. The line gains `tree` (Q36).
- [x] A test that failed and then passed on the same tree and branch is appended to the flaky list once; a pass on a different tree appends nothing. `test_a_test_that_failed_then_passed_on_the_same_tree_goes_to_the_flaky_list_once`, plus the recheck and once-per-name unit test.
- [x] A failure that is not a timeout still gets no rerun (a test on a temp vitest project). The existing `runTests.test.mjs` case "never retries a real failure, even beside a timeout that would pass alone", as the spec session ruled.
- [x] No line holds an absolute path (a test plants one in a note and the runner drops or shortens it). `test_a_gate_note_joins_its_entry_with_absolute_paths_shortened` plants paths in a string, a key and a list.
- [x] The workflow doc's run log table lists each new field. `tree`, `note`, `noteDropped`, a note-field table, and the flaky list.
- [x] The hook tests pass, and the run time of each test file is stated in the `## Landed` section.
- [x] The mutation list has an entry for each new rule, and each entry goes red. 26 new entries in `verify_prepare.py`, each run and killed for the named test.
- [x] The `## Landed` section lists every changed file in the hooks folder.

## Landed

**Hooks folder files changed** (not committed there; the spec session commits them):

- `~/.claude/hooks/ticket_gates.py`: the gate note, `tree`, the flaky list.
- `~/.claude/hooks/test_prepare.py`: `assert_run` accepts `tree`; seven new tests.
- `~/.claude/hooks/verify_prepare.py`: 26 new mutations, and the run-log append entry follows the renamed line.
- `~/.claude/hooks/implement-workflow.md`: the run log section.

**Test run times** (2026-12-07, other sessions' gates running beside them):

| File | Tests | Time |
|---|---|---|
| `test_prepare.py` | 102 | 593 s |
| `test_landing.py` | 40 | 388 s |
| `test_target_branch.py` | 19 | 64 s |
| `test_worktree_entry.py` | 23 | 49 s |
| `test_cross_repo.py` | 11 | 25 s |
| `scripts/gateNote.test.mjs` | 6 | 4.1 s |
| `scripts/runTests.test.mjs` + `narrowedRerun` + `affectedTests` + `gateNote`, after the rebase onto ticket 06 | 74 | 49 s |

The new mutations ran through a filtered copy of the mutation loop, about 160 s in total. The full `verify_prepare.py` (all entries plus the traced suite) did not run.

The new runTests case "names a test a rerun of the named-file call turned green" runs 4.3 s idle, over the 2 s script budget. It needs three real vitest calls, and no lower seam joins the two calls' lists.

**Not verified**

- The full `verify_prepare.py` run with coverage. Only the new and changed entries ran.

**For you**

- `flaky-tests.jsonl` starts empty. The audit (ticket 02) is its first reader.
- Note size limit is 16 KB, not the 4 KB proposed in Q34: 20 long test names plus the selection line can pass 4 KB.
