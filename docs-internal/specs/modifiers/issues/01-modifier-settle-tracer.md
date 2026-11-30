# 01: Modifier Settle Tracer

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Model, Settle and ledger)

Model rationale: a new core settle module, ledger shape and derivation path that every later ticket builds on.

## What to build

The engine gets one Modifier settle module, one Modifier ledger in the save and one Modifier delta per stat. Named Effects move onto it first, since they have not shipped: every Effect behavior from the Effects spec (stack modes, caps, expiry, exact reversal, tags, each-turn scripts, Hidden, entity holders) works exactly as before, now through Modifiers. Items and traits keep their current paths until tickets 03 and 04.

## Acceptance criteria

- [x] A pure Modifier settle module takes the world, the ledger and the turn's applications and removals, and returns the new ledger, stat writes and log events. Tested directly. (`src/lib/modifierSettle.ts`, `settleModifiers`; `modifierSettle.test.ts`, `.writes`, `.retime`.)
- [x] The Effect settle's tests pass against the Modifier settle with unchanged expectations (stack modes, cap, Permanent, exact expiry, reversal after an in-between change, tag removal, missing-stat diagnostic, entity and persona holders). (Moved to `modifierSettle*.test.ts`; only record-shape assertions changed, per ruling Q2; the spec review compared every behavior assertion.)
- [x] Min, max and regen derive through one Modifier delta per stat that replaces the Effect delta. (`modifierDelta` in `boundsUnderCode`, `traitRuntime.ts`; "derives max and regen from the copies in force" test.)
- [x] The save holds the Modifier ledger in place of the Effect ledger; save and load keep copies with the same time left. No conversion from the unreleased Effect ledger is written. (`GameState.modifiers`; `GameplayContext.effects.test.tsx` round-trip time-left tests; save-format 15 signal and fixture read `modifiers`.)
- [x] The commit's shared expiry step (`turnEffectsAt`, used by the live turn and the stat re-roll) runs the Modifier settle. (The Turn Landing recording-port check waits for the Turn Landing tickets; spec session ruling Q1.) (`computeTurnCommit.test.ts` "lands the Modifier settle at the turn's end…"; goes red when the step stops expiring.)
- [x] `CONTEXT.md` gains **Modifier**; Effect and Effect Copy point at it.
- [x] Changelog fragment written. (`docs-internal/changelog.d/modifiers-01.md`.)

## Landed

**Not verified**
- None. Stack Mode's glossary entry is unchanged; its strength rule and per-source chains arrive with ticket 02.

**For you**
- ⚠️ Export shape: saves change (`effects` → `modifiers`, a copy gains `origin`, `effectDelta` → `modifierDelta`). Still unreleased format 15, no conversion.
- No player-visible change: play a world with Effects (emberwatch) and check that an Effect starts, shows its time left, and ends on time after a save and load.
