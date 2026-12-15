# 01: Remote Self-Run End to End

Status: ready-for-agent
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

- [ ] Local lane free → the self-run runs locally, `host` names the main PC.
- [ ] Local lane held, server free → the self-run runs on the fake server; PASS/FAIL lines, the log file, exit codes and the note match a local run of the same gates.
- [ ] A red server gate reports red with its own exit code.
- [ ] Config off, no entry, or an unreachable server → the run stays local.
- [ ] Uncommitted and untracked files reach the server checkout; ignored files do not.
- [ ] A held server claim makes a second remote attempt wait or go local, never share the server.
- [ ] Prepare and loose runs never take the server.

For you: one real self-run on server-pc while another run holds the local lane; check the log and that `host` reads server-pc.
