# 07: Fall Back When the Server Never Answers

Status: done
Base: 049b26e (~/.claude)
Source: close review 2026-12-15: `ServerLane.read` has no timeout; a live sshd whose `gate_lane.py` stalls before its first frame holds the self-run in the `gate_lock` poll forever (US11: an unreachable server costs only a short check).
Blocked by: 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because a timeout on the claim read changes how the runner decides between busy, down and slow.

## What to build

The claim call answers within a short limit or counts as down: the run waits for the local lane and marks the server down, as an unreachable server does today. During gates, silence past the heartbeat window counts as an outage (06's re-queue path). Built in `~/.claude` as a plain session (spec Q16).

- [x] A fake server that never sends its first frame → the run notes the server as down and runs locally, within the limit.
- [x] A fake server that stops sending frames mid-gate → the run re-queues locally with `outage`.
- [x] A slow gate with heartbeats arriving is not cut off.

For you: none beyond the tests.

## Landed

`821a095` in `~/.claude`. The runner reads frames on a thread. No first frame in 15 s (Q21) counts as down, as an unreachable server does. `gate_lane.py` sends `H` every 5 s from the claim on and names `beat` in `C`. After the claim, 30 s with no frame is an outage on 06's path. A server that names no beat is never cut off. Gates: 42 lane tests green (241 s), `verify_gate_lane.py` exit 0 with 7 new rows killed. Deployed to server-pc, and the live check passed: the claim took 1.0 s, `H` arrived at 6, 11 and 16 s, and the claim was free on close.

For you: nothing.
