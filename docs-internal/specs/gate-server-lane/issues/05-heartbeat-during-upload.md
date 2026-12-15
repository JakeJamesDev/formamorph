# 05: Drop the Server Claim When the Upload Stalls

Status: needs-triage
Source: close review 2026-12-15: the server starts its heartbeat watch only after the upload, so a network drop mid-upload holds the claim until TCP gives up (about 2 h).
Blocked by: None
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it changes when the server's lease watch starts, a concurrency change in the claim script.

## What to build

A run whose connection goes silent at any point after it takes the claim releases the claim within the silence limit (Q18). Today the upload phase (job, bundle, patch and archive frames) has no watch. Built in `~/.claude` as a plain session (spec Q16), deployed to server-pc.

- [ ] A fake stream that goes silent during the bundle upload → the server exits and the claim is free within the silence limit.
- [ ] A slow but live upload (heartbeats arriving) is not cut off.
- [ ] fmctl's tile returns to Idle after the stalled run's claim drops.

For you: on server-pc, cut the runner's network mid-upload and confirm the claim frees within the limit.
