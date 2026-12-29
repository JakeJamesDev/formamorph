# 03: Run the Check on server-pc

Status: ready-for-agent
Blocked by: 02 — Report and Log a Check
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: high, because of concurrency: a second lane runs beside the gate lane from the same script. A shared path or a wrong claim can spoil another session's gate run without an error.
Spec: `docs-internal/specs/mutation-check/spec.md` (Q11, Q12, "Server", "Time limit")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

The check runs on server-pc by default, in its own queue, while gate runs go on beside it.

- It uses the gate lane's script and transport under its own root folder, so nothing on the server is shared with a gate run except the Off switch.
- Low CPU priority, and the worker count that ticket 01 measured.
- Test timing pauses for a check as it does for a gate run.
- Deploy only while no run holds the claim. The gate lane must work the same before and after.
- If the user chose another place after ticket 01, the spec session rewrites this ticket first.

## Acceptance criteria

- [ ] In the tests, a gate run and a check of the same ticket branch hold their claims at the same time. Each tests its own tree, and neither removes the other's worktree or install.
- [ ] A second check waits for the first. After 5 minutes it prints "not run: queue", logs it and exits 0.
- [ ] The queue, the checkout and the install do not count toward the 10 minutes.
- [ ] At the limit, and when the session is killed, the command on the server ends and the claim is free.
- [ ] The gate lane's Off switch stops a new check, and "not run" names it. So does an unreachable server. The check never moves to the main PC by itself.
- [ ] Test timing does not start a file while a check runs, and it stops the file it is timing when a check starts.
- [ ] Results print while the check runs, and a stopped run keeps them.
- [ ] The gate lane's own tests pass with no change to their assertions.
- [ ] One real check runs on server-pc beside a real gate run. The Landed section has both times, and the gate run is within the limit that the stop gate set.
- [ ] The server notes describe the new root, its queue and how to deploy it.

For you: nothing.
