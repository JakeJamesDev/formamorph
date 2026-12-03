# 03: Conflict Check Before The Queue

Status: ready-for-agent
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

- [ ] A prepare whose commits conflict with main stops before it joins the queue, with the conflict output prepare prints today.
- [ ] A prepare that waits behind another stops when that landing creates a conflict, and its queue entry is gone.
- [ ] After a conflict stop, a later prepare in the queue takes its turn without waiting for the stopped one.
- [ ] With no conflict, prepare's output and the landed commit are the same as before the change.
- [ ] The check leaves the worktree, the index and the branch unchanged when it finds no conflict.
- [ ] The final rebase, the gates and the landing still run under the lock.
- [ ] The hook tests pass, and the run time is stated in the `## Landed` section.
- [ ] The mutation list for prepare has an entry for the new check, and each entry goes red.
- [ ] The workflow doc's prepare section and its output table describe the early stop.
- [ ] The `## Landed` section lists every changed file in the hooks folder.
