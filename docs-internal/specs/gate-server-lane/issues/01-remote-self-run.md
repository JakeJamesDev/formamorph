# 01: Remote Self-Run End to End

Status: ready-for-human
Base: a1697953ddfd1e4cc2f7abf3adbff0667f1a610a
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it changes the landing hooks' gate lock and adds a concurrent second lane, where a wrong claim or exit code hides from the gates.

## What to build

A ticket self-run that finds the local lane held runs its review gates on server-pc instead of waiting, and the session sees the same output, log, exit codes and gate note as a local run. Built in `~/.claude` as a plain session (spec Q16), not through `/implement`.

- A `remoteLane` entry in the repo's ticket config (host, on/off). No entry or off keeps everything local.
- The server claim: one exclusive file lock on the server, held by the run's ssh session as a lease. The first ssh call takes the claim, reports the server's refs, and exits fast when the claim is busy. Its source lives in `~/.claude` and this ticket deploys it to server-pc.
- Lane choice for the run at the head of the queue: local lane free → local. Local lane held and server claim free → server. Unreachable server → local, after one short check.
- Transport: a git bundle of the commits the server lacks (merge base included), a patch of uncommitted tracked changes, and an archive of untracked files that are not ignored. `.env*` and other ignored files stay local (Q14).
- The server runs the review gate list with `{base}` replaced, in a per-run checkout. Output streams into the local gate log as it arrives. Each gate's exit code travels as an in-band marker line; ssh's own exit code never decides a gate result.
- The gate note comes back to the local note path before the runner reads it.
- `gate-runs.jsonl` gets a `host` field.
- The test seam: the real gate CLI against temp repos, with ssh replaced by a fake that runs the "server" in a second temp directory with the real claim file.

- [x] Local lane free → the self-run runs locally, `host` names the main PC.
- [x] Local lane held, server free → the self-run runs on the fake server; PASS/FAIL lines, the log file, exit codes and the note match a local run of the same gates.
- [x] A red server gate reports red with its own exit code.
- [x] Config off, no entry, or an unreachable server → the run stays local.
- [x] Uncommitted and untracked files reach the server checkout; ignored files do not.
- [x] A held server claim makes a second remote attempt wait or go local, never share the server.
- [x] Prepare and loose runs never take the server.

For you: one real self-run on server-pc while another run holds the local lane; check the log and that `host` reads server-pc.

## Landed

Commit `b02c9ba` in `~/.claude` (server script deployed to server-pc as `/opt/gate-lane/gate_lane.py`, state in `/srv/gate-lane`).

- Tests: `hooks/test_gate_lane.py`, 13 tests, 57 s; `hooks/verify_gate_lane.py` kills all 26 mutations. `verify_prepare.py` kills 219; its "a main run names no tree" survives on the base commit too (pre-existing).
- Coverage: `ticket_gates.py` 512/627, `gate_lane.py` 143/172. The misses are the Linux-only `node_modules` and `flock` paths, which real runs on server-pc covered, and transport error branches.
- Real runs from temp repos: a throwaway repo (exit 4 carried, note back, ignored file stayed local, 1.2 s) and a formamorph clone (`node_modules` linked to `~/gates/formamorph`, Node 24.18.0, first full sync 25 s).
- Found while building: formamorph's `.env` is tracked, so it is in every bundle as committed history. The `.env*` guard covers untracked files only.

For you: one real self-run on server-pc while another run holds the local lane; check the log and that `host` reads server-pc. Add `"remoteLane": {"host": "server-pc", "on": true}` to formamorph's `.claude/ticket-worktrees.json` first.
