# 05: Correction Span from the Last Scene

Status: ready-for-human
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

- [x] Correction 20:00→18:00, an item use, then correction 18:00→15:00: the second line says 5 hours earlier. `actionList.test.ts` "tells the second of two stacked corrections its full distance from the last scene"
- [x] A 2h wait, an action, a 1h wait, an action, then a correction of 2h: the last line does not say earlier, because the net change is forward. "tells a correction whose net change is forward as later, and keeps per-entry wait spans"
- [x] A single correction keeps today's line. The existing correction tests pass unchanged
- [x] Probe on the stacked case against a control, with ticket 03's metric and the spec's bar, in one batch. Run `action-list/2026-12-15T16-09-15-859Z`, below

## Landed

- **Forward-net wording** (spec session ruling, 2026-12-15): it reads "Time correction: it is <daypart>, <span> later than the last scene", not "<span> passed". The wait lines before it are already told, so "passed" would count the time twice.
- **Net zero** (ruled to keep): "Time correction: it is <daypart>, the same time as the last scene".
- **Scene origin**: the first clock entry's `from` in the whole live list, hidden entries included. `ToldAction` carries it as `scene`.
- Both guards were reverted one at a time: each failed its tests.

**Probe** (`action-list-probe.mjs --only correction-stacked,correction-forward,correction-same --runs 10`, cloud default, thinking off, one batch). On target = the opening is at the target daypart, and neither "passed" nor "earlier" fired.

| Case | Control | A: per-entry spans | B: shipped |
|---|---|---|---|
| Stacked, 20:00 → 15:00 | 0/10 | 8/10 | 8/10 |
| Forward net, +1 h | 5/10 | — | 10/10 |
| Same time | 6/10 | — | 9/10 |

"Passed", "rewind" and "earlier" were 0/10 in every arm. A and B tie, as the spec session expected: the daypart judge cannot tell 3 hours from 5. The bar is no regression. The forward and same-time controls start in the same daypart, so they are absolute checks. Hand-read openings of the forward and same-time runs match their judge calls.

**Not verified**: none.

**For you**
- Correct the clock twice with an action between in a real game and read the next narration (status panel clock, then the next turn).
