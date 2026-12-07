# 04: Spec Carry Restore

Status: ready-for-agent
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

- [ ] A carried-only spec file that main changed on the same lines causes no conflict, and the pending edit lands once.
- [ ] A spec file the ticket edited keeps the ticket's edit in the landed commit.
- [ ] A spec file the ticket edited on lines main also changed still stops on a conflict.
- [ ] After the landing, a pending spec edit made after the carry is still uncommitted in the main checkout, whole and not doubled.
- [ ] A ticket that amended its own work into the entry carry commit is treated by file content, not by commit: its edited files are kept.
- [ ] The run log line carries the count of files given back.
- [ ] The workflow doc describes the rule.
- [ ] The hook tests pass, and the run time of each test file is stated in the `## Landed` section.
- [ ] The mutation list has an entry for each new rule, and each entry goes red.
- [ ] The `## Landed` section lists every changed file in the hooks folder.
