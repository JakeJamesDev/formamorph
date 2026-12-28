# 03: Time Files While the Server Is Quiet

Status: ready-for-agent
Blocked by: 02 — Time One File on server-pc
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: high, for a named risk: concurrency between the worker and the gate lane, where a mistake slows or blocks every gate run.
Spec: `docs-internal/specs/server-test-timing/spec.md` (R1, R2, D1, D2, "The worker", "Quiet", "The gate lane's part")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

A service on server-pc works through a list of test files, one at a time, while the machine is quiet. A gate run, GPU work, other CPU work or an Off flag stops the file at once, and the worker repeats it later. A gate run never waits for timing and never finds the lane busy because of it.

It lands installed and turned off. In this ticket, a session puts the list on the server by hand.

This ticket owns the list's format, the failure list, the Off flag and the small status file that the tile will read. The status holds the state with its reason, the current file, the group's progress and the last sign of life.

The worker runs a repo's groups after calibration only when that repo has server limits.

## Acceptance criteria

- [ ] A gate run that starts during a timing test finds the lane free, and no timing process is alive when its first gate starts. This is checked live with a real Godot test too.
- [ ] The same holds when the gate run arrives between the worker's check and the start of its file.
- [ ] The worker takes no lock on the gate lane's claim, not even for a moment.
- [ ] A timing process that refuses to end does not stop the gate run, and the log says so.
- [ ] A gate run that arrives during an install, a build or a Godot import stops it before its first gate. The setup is complete before the next file runs.
- [ ] A file that leaves a child process behind, green or red, leaves none after the worker moves on. That includes a child that started its own session.
- [ ] With the GPU busy, or one other process filling one core, no file starts. Such work stops a running file. When the machine is quiet again, the next file starts.
- [ ] A model that is loaded and answers nothing does not stop timing. The worker's own CPU use does not either.
- [ ] A cut run stores no time and is not listed as failed. The file runs again, and after three cuts in a row it goes to the end of its group.
- [ ] A file that fails or runs for 10 minutes is listed with the end of its output, and the next file runs.
- [ ] Timing's Off and Gate Lane's Off each stop the current file and keep the next from starting, also after a restart of the service.
- [ ] No group after calibration starts for a repo without server limits.
- [ ] The gate lane's own tests pass unchanged.
- [ ] The server notes name the service, its folders and its Off switch.

For you: nothing. The service is off when this lands.
