# 05: Drop the Server Claim When the Upload Stalls

Status: done
Base: c9b4c33 (~/.claude)
Source: close review 2026-12-15: the server starts its heartbeat watch only after the upload, so a network drop mid-upload holds the claim until TCP gives up (about 2 h).
Blocked by: None
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it changes when the server's lease watch starts, a concurrency change in the claim script.

## What to build

A run whose connection goes silent at any point after it takes the claim releases the claim within the silence limit (Q18). Today the upload phase (job, bundle, patch and archive frames) has no watch. Built in `~/.claude` as a plain session (spec Q16), deployed to server-pc.

- [x] A fake stream that goes silent during the bundle upload → the server exits and the claim is free within the silence limit.
- [x] A slow but live upload (heartbeats arriving) is not cut off.
- [x] fmctl's tile returns to Idle after the stalled run's claim drops.

For you: on server-pc, cut the runner's network mid-upload and confirm the claim frees within the limit.

## Landed

`049b26e` (server watch from the claim on) and `89cae4a` (mutation rows), in `~/.claude`. Deployed to server-pc `/opt/gate-lane/gate_lane.py` 2026-12-15.

- The server's silence watch now starts when it takes the claim. Upload bytes count as signs of life, and the limit is 30 s until the job frame names its own.
- No runner change: the current runner works unchanged.
- Tests: `hooks/test_gate_lane_stall.py` (3 cases, 16 s) with the fake `hooks/fixtures/stall_ssh.py`. The tile case checks fmctl's `lane_state` reads running during the stall and idle after it. All 75 mutations in `verify_gate_lane.py` are killed.
- Live on server-pc: a real ssh session took the claim, sent 1 KB of a bundle frame, then went silent. The claim freed after 30.2 s, and no `gate_lane.py` process was left.
- Known limit: the runner sends nothing while it builds the bundle and archive before the job frame. A local build longer than 30 s would drop a healthy claim and re-queue the run locally. The measured first bundle took 9 s.

For you: on server-pc, cut the runner's network mid-upload and confirm the claim frees within 30 s.
