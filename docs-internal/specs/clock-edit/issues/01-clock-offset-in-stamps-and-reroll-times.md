# 01: Clock Offset in Stamps and Re-roll Times

Status: ready-for-human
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

- [x] A turn with a non-zero offset in a test fixture moves every later stamp by that offset, with its sign — `gameClock.test.ts` "moves the turn that absorbed a clock edit…"; `turnBanding.test.ts` "carries the signed clock offset through"
- [x] A negative offset yields a stamp earlier than the previous turn's without an error — `gameClock.test.ts` "puts a turn after a backward correction…"
- [x] A stat re-roll of the latest turn, with the live clock moved after the turn, lands its clock, Effect step and regen from the state at send — `GameViewer.clockAdvance.test.tsx` "lands a stat re-roll from the turn's start as sent…" (clock, stat code, regen, stat request time); `turnLanding.test.ts` "sets a re-roll's live clock…"; `turnLanding.memory.test.ts` Effect times equal the live landing's; `GameViewer.rerollStop.test.tsx` a Stop puts the moved clock back
- [x] A choice re-roll in the same setup reads the same start — `GameViewer.choicesWrite.test.tsx` "reruns over the turn's start as sent when the live clock moved since…"
- [x] A save with no offset field loads and stamps as before — the existing `hoursByPosition` and `parseTurns` cases carry turns with no offset field and keep their values

For you: none.

## Landed

- The choice re-roll's AI request reads the live clock on purpose (spec-session ruling): a choice offers the player's next action, which happens at the live time. Its replayed scripts and landing read the turn's start and end.
- The stat re-roll's stat request reads the turn's start plus the replayed runs' advances, as the live request did.

**Not verified:** none.

**For you:** none.
