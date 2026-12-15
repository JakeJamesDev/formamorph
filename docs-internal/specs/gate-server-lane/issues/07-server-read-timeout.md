# 07: Fall Back When the Server Never Answers

Status: needs-triage
Source: close review 2026-12-15: `ServerLane.read` has no timeout; a live sshd whose `gate_lane.py` stalls before its first frame holds the self-run in the `gate_lock` poll forever (US11: an unreachable server costs only a short check).
Blocked by: 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because a timeout on the claim read changes how the runner decides between busy, down and slow.

## What to build

The claim call answers within a short limit or counts as down: the run waits for the local lane and marks the server down, as an unreachable server does today. During gates, silence past the heartbeat window counts as an outage (06's re-queue path). Built in `~/.claude` as a plain session (spec Q16).

- [ ] A fake server that never sends its first frame → the run notes the server as down and runs locally, within the limit.
- [ ] A fake server that stops sending frames mid-gate → the run re-queues locally with `outage`.
- [ ] A slow gate with heartbeats arriving is not cut off.

For you: none beyond the tests.
