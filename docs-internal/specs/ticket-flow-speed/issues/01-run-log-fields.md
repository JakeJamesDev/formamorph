# 01: Run Log Fields

Status: ready-for-agent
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

- [ ] A red test run's log line names its failed tests; a run with more than 20 carries 20 names and the full count.
- [ ] A full selection carries its reason, and a narrowed run carries its counts, in the same words the gate prints.
- [ ] A test that the timeout rerun turned green is named in the line.
- [ ] A lint run on every file is marked in the line; a changed-file run is not.
- [ ] A gate that writes no note gives the same line as before the change.
- [ ] A test that failed and then passed on the same tree and branch is appended to the flaky list once; a pass on a different tree appends nothing.
- [ ] A failure that is not a timeout still gets no rerun (a test on a temp vitest project).
- [ ] No line holds an absolute path (a test plants one in a note and the runner drops or shortens it).
- [ ] The workflow doc's run log table lists each new field.
- [ ] The hook tests pass, and the run time of each test file is stated in the `## Landed` section.
- [ ] The mutation list has an entry for each new rule, and each entry goes red.
- [ ] The `## Landed` section lists every changed file in the hooks folder.
