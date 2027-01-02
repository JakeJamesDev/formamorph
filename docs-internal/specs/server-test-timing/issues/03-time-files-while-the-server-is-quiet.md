# 03: Time Files While the Server Is Quiet

Status: done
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

Ticket 02 built what this ticket calls. Its `## Landed` has the details:

- `timing_setup.run(clone)` runs the stale setup steps, and starts again from a clean state after a cut.
- `has_limits(machine, repo)` says whether a repo has server limits. An empty row counts.
- `TIME_TEST_CGROUP` names the cgroup folder whose CPU use the timing command leaves out. The worker sets it to the service's.
- A .NET build server that another run left alive is not reused and not stopped.

## Acceptance criteria

- [x] A gate run that starts during a timing test finds the lane free, and no timing process is alive when its first gate starts. This is checked live with a real Godot test too.
- [x] The same holds when the gate run arrives between the worker's check and the start of its file.
- [x] The worker takes no lock on the gate lane's claim, not even for a moment.
- [x] A timing process that refuses to end does not stop the gate run, and the log says so.
- [x] A gate run that arrives during an install, a build or a Godot import stops it before its first gate. The setup is complete before the next file runs.
- [x] A file that leaves a child process behind, green or red, leaves none after the worker moves on. That includes a child that started its own session.
- [x] With the GPU busy, or one other process filling one core, no file starts. Such work stops a running file. When the machine is quiet again, the next file starts.
- [x] A model that is loaded and answers nothing does not stop timing. The worker's own CPU use does not either.
- [x] A cut run stores no time and is not listed as failed. The file runs again, and after three cuts in a row it goes to the end of its group.
- [x] A file that fails or runs for 10 minutes is listed with the end of its output, and the next file runs.
- [x] Timing's Off and Gate Lane's Off each stop the current file and keep the next from starting, also after a restart of the service.
- [x] No group after calibration starts for a repo without server limits.
- [x] The gate lane's own tests pass unchanged.
- [x] The server notes name the service, its folders and its Off switch.

For you: nothing. The service is off when this lands.

## Landed

`~/.claude` commits `ca0fae1` (code) and `9e2a5f7` (server notes), not pushed. Deployed to server-pc on 2026-12-28, while no run held the claim: `/opt/gate-lane/gate_lane.py`, `/srv/test-timing/hooks/`, `/etc/systemd/system/test-timing.service`. The service is enabled and active, and its status says `off`, also after a restart. One gate session on a temporary root went through the deployed lane script (0.2 s).

The lane script from before is `/opt/gate-lane/gate_lane.before-timing.py`.

**Proof per criterion** (live on server-pc's cgroups with a temporary root, if nothing else is named)

1. The gate run got the claim at once, and 0 timing processes were alive at its first gate. A stand-in file with a child in its own session was cut, and so was the real `Game/Tests/DungeonWalkTest.cs` (8 processes in the job, Godot among them, 0 alive).
2. Both race cases: a gate run between the check and the start, and one after the last look. The held process was killed and the file did not run.
3. 1,579 tries to take the claim while the worker ran, 0 refused. The worker reads `/proc/locks`.
4. The first gate waited 5.1 s and then ran. Its log starts with "Test timing did not end within 5 s. The gates run beside it." No process that survives a kill was to be had, so a folder stood in for its cgroup.
5. Cut with 4 processes in the job and 0 alive at the first gate: `npm ci` (formamorph), the .NET build and the Godot import (StandAndFight). Afterwards the setup was complete, and the test file ran and got its result.
6. Green, red, and a child with its own session: none alive after the worker moved on.
7. One process that fills one core, and a model that answers: each kept a file from starting and stopped a running one. The next file started when it was quiet again.
8. A loaded model that answers nothing (3,428 MiB) and six busy cores of the worker's own job for 8 s: no cut.
9. A cut run stored nothing, was not listed as failed and ran again. After three cuts in a row the file went to the end of its group (tests on the main PC).
10. A red file and a file over the time limit were listed with the end of their output, and the next file ran. The tests shorten the limit; the service has 600 s.
11. Both Off flags stopped the file and kept the next from starting, also after a restart.
12. A group after calibration left out the repo without limits.
13. `test_gate_lane.py` 45 passed (305 s), `test_gate_lane_stall.py` 3 passed (22 s), both unchanged.
14. `~/.claude/notes/server-pc.md`, "Test timing".

`test_timing_worker.py`: 37 tests, 143 s, stamped. `verify_timing_worker.py`: 58 of 58 mutations bite (3 m 28 s). `verify_timing_worker_live.py` holds the live proofs. After most of them, `gate_lane.py` got one change: tests can shorten its 5 s wait. The Godot test, build and import cuts ran on the final code.

**For later tickets**

- File formats (list, results, failures, status): the docstring of `timing_worker.py`. Whoever sends a list replaces the whole `list.json`.
- A commit must be in the server's clone before the list names it. The worker does not fetch.
- `waiting` has two reasons that the spec does not name: `measuring` (the first seconds) and `leftover` (processes of the last job do not end).
- `skipped` in the status names each repo whose setup failed, with the reason. After three failures in a row the worker stops trying, until a new commit, a changed script or a newer `after`.
- A changed script in `hooks/` restarts the worker between two files.
- `ctl` is `fmctl:ben` 2775, like the gate lane's, so the control page can set the Off flag.
- The control page's trash listing uses about 2 s of one core each time it runs. That is about 1% over the worker's 10 s window, so it stops nothing.
