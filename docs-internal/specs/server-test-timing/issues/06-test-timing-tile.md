# 06: Test Timing Tile

Status: done
Blocked by: 05 — Show Server Times in the Slow List
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: it copies the Gate Lane tile, and the spec lists its states.
Spec: `docs-internal/specs/server-test-timing/spec.md` (Q2, US 22 to 26, "The tile")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

The server-pc control page shows a Test Timing tile beside Gate Lane. It shows what timing does now, how far it is, and how many files are over their limit. Its button turns timing on and off.

Ticket 03 writes the status file, `/srv/test-timing/status.json` (format: docstring of `~/.claude/hooks/timing_worker.py`). Three things go beyond the spec:

- It has no count of files over their limit yet. This ticket adds it: the worker calls `timing_slow.server_over(ROOT, time_test.expectation)`, writes the number to the status, and counts again only when `list.json` or a record changed. The page reads it from the status file. The count was 8 on 2026-12-28, all in FormamorphServer.
- Waiting has more reasons than the spec names: `measuring` (the first seconds), `leftover` (processes of the last file do not end), `gpu-unreadable` and `list` (the list cannot be read).
- `skipped` names each repo whose setup failed, with the reason.

The groups are named `calibration`, `likely-slow`, `untimed`, `rest` and `keep-up`. Timing scripts reach the server with a commit in `~/.claude` and `python ~/.claude/hooks/time_test.py --send`.

The page can write the Off flag, `/srv/test-timing/ctl/off`. A sign of life is at most 5 s old while the worker runs.

## Acceptance criteria

- [x] The tile shows each state of the spec: Off, Waiting with its reason, Timing with the repo and file, Needs Approval, Up to Date and Not Responding.
- [x] A repo whose setup failed is named on the tile.
- [x] When the CPU is busy, the tile names the process that uses the most.
- [x] Below the state are the group's progress, the number of files over their limit, and the number of failed files. The over number equals what `--slow` lists from server times right after a send.
- [x] Off stops the current file within a few seconds. Off stays off after a reboot.
- [x] A worker that gives no sign of life shows as Not Responding, not as its last state.
- [x] The page reads only the status file, never the records.
- [x] The Gate Lane tile looks and acts as before.
- [x] Frames of the states Off, Waiting, Timing and Not Responding are in `.scratch/frames/timing-<state>.png`, at the page's desktop width and at 390 px.

For you: open the server-pc control page and check that the tile reads well beside Gate Lane.

## Landed

`~/.claude` `0fc2355`, 2026-12-28. The page is deployed on server-pc, and the worker script went with `--send`. The service is off.

**Proof per criterion**

- **States:** `TimingState` tests in `fmctl/test_app.py`. A headless browser on test data read every state at 1280 and 390 px, including Setting Up and a gate wait.
- **Setup failed:** the same browser run shows `FormamorphServer skipped: exit 1`. The status passes `skipped` through (test).
- **CPU process:** the tile shows `CPU busy: <name> uses the most` (browser run). `QuietTests` proves that the worker names the process.
- **Numbers and over count:** live after a send, the status file said `over: 8`. `--slow` listed 8 files over by server time (FormamorphServer 8, the other repos 0). Three worker tests cover the recount, and four mutations in `verify_timing_worker.py` bite.
- **Off:** on server-pc, on a temporary root with a real cgroup and the deployed `app.py`, three processes ended 0.02 s after the page's Off. That worker looked every 0.1 s; the service looks every 1 s. Off held after a restart of the service. **The server was not rebooted:** the flag is a file on its disk.
- **Not Responding:** the same live proof, 22 s after the worker ended. Unit tests cover the 20 s limit.
- **Only the status file:** a test records each file that `timing_state` reads. It also checks that the Off flag exists.
- **Gate Lane:** its markup and script did not change. The browser run read `Idle` and `Turn Off` in every state.
- **Frames:** `.scratch/frames/timing-{off,waiting,timing,not-responding}[-390].png`, each from test data.

**Tests:** fmctl 107 in 3.9 s. `test_timing_worker` 40 in 146 s. 14 of 14 `app.py` mutations bite. The full `fmctl` run prints a Windows socket trace from a server thread; the commit before this one prints it too.

**For later tickets**

- The status file has `over` (null when the worker cannot count). Ticket 07 turns timing on with the tile's button or by moving the flag to `/srv/trash/`.
- At 390 px, the button moves down one row when Activity grows. A second click there hits nothing. Gate Lane does the same.
- The page before this ticket is in `/srv/trash/fmctl-*.before-timing-tile` on server-pc.
