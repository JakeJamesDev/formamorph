# 06: Test Timing Tile

Status: ready-for-agent
Blocked by: 05 — Show Server Times in the Slow List
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: it copies the Gate Lane tile, and the spec lists its states.
Spec: `docs-internal/specs/server-test-timing/spec.md` (Q2, US 22 to 26, "The tile")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

The server-pc control page shows a Test Timing tile beside Gate Lane. It shows what timing does now, how far it is, and how many files are over their limit. Its button turns timing on and off.

## Acceptance criteria

- [ ] The tile shows each state of the spec: Off, Waiting with its reason, Timing with the repo and file, Needs Approval, Up to Date and Not Responding.
- [ ] When the CPU is busy, the tile names the process that uses the most.
- [ ] Below the state are the group's progress, the number of files over their limit, and the number of failed files. The over number equals what `--slow` lists from server times.
- [ ] Off stops the current file within a few seconds. Off stays off after a reboot.
- [ ] A worker that gives no sign of life shows as Not Responding, not as its last state.
- [ ] The page reads only the status file, never the records.
- [ ] The Gate Lane tile looks and acts as before.
- [ ] Frames of the states Off, Waiting, Timing and Not Responding are in `.scratch/frames/timing-<state>.png`, at the page's desktop width and at 390 px.

For you: open the server-pc control page and check that the tile reads well beside Gate Lane.
