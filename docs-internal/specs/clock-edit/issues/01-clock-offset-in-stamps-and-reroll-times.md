# 01: Clock Offset in Stamps and Re-roll Times

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it changes the save shape (a per-turn clock offset) and the stat re-roll's landing input, where a wrong start time hides from the gates.

## What to build

The prefactor that lets later tickets move the clock between turns.

- Each stored turn gains a signed **clock offset** beside its narrated duration: the net clock edits since the previous turn's end. Nothing writes a non-zero offset yet, so every turn stores zero or none.
- The stamp math (log times, recap stamps, memory "when") reads narrated duration plus offset. Its doc comment stops calling the positions monotonic.
- A stat or choice re-roll reads the turn's start from the state at its send, and its end as that start plus the narrated duration. It never derives either from the live clock.
- Regen, stat code, Each Turn ticks and re-rolls keep reading the narrated duration alone.

Spec: Q7, Q11; Implementation Decisions, Stamps and Re-roll start and end.

## Acceptance criteria

- [ ] A turn with a non-zero offset in a test fixture moves every later stamp by that offset, with its sign
- [ ] A negative offset yields a stamp earlier than the previous turn's without an error
- [ ] A stat re-roll of the latest turn, with the live clock moved after the turn, lands its clock, Effect step and regen from the state at send
- [ ] A choice re-roll in the same setup reads the same start
- [ ] A save with no offset field loads and stamps as before

For you: none.
