# 05: Correction Span from the Last Scene

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it changes narrator prompt text that needs probe numbers.

## What to build

A player corrects the clock twice with another action between, and the narrator gets the true distance from the last scene.

- The correction line's span counts from the last scene's time (the turn's end before any live clock entry), not from the previous clock entry (Q17).
- A correction whose net change from the last scene is forward no longer claims to be earlier. It reads as time passing, like a wait.
- Wait lines keep their per-entry spans; they already add up.

Spec: Q6, Q17; gap triage of 2026-12-15.

## Acceptance criteria

- [ ] Correction 20:00→18:00, an item use, then correction 18:00→15:00: the second line says 5 hours earlier
- [ ] A 2h wait, an action, a 1h wait, an action, then a correction of 2h: the last line does not say earlier, because the net change is forward
- [ ] A single correction keeps today's line
- [ ] Probe on the stacked case against a control, with ticket 03's metric and the spec's bar, in one batch

For you: correct the clock twice with an action between in a real game and read the next narration (status panel clock, then the next turn).
