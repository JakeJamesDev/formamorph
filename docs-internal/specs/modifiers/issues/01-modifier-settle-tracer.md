# 01: Modifier Settle Tracer

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Model, Settle and ledger)

Model rationale: a new core settle module, ledger shape and derivation path that every later ticket builds on.

## What to build

The engine gets one Modifier settle module, one Modifier ledger in the save and one Modifier delta per stat. Named Effects move onto it first, since they have not shipped: every Effect behavior from the Effects spec (stack modes, caps, expiry, exact reversal, tags, each-turn scripts, Hidden, entity holders) works exactly as before, now through Modifiers. Items and traits keep their current paths until tickets 03 and 04.

## Acceptance criteria

- [ ] A pure Modifier settle module takes the world, the ledger and the turn's applications and removals, and returns the new ledger, stat writes and log events. Tested directly.
- [ ] The Effect settle's tests pass against the Modifier settle with unchanged expectations (stack modes, cap, Permanent, exact expiry, reversal after an in-between change, tag removal, missing-stat diagnostic, entity and persona holders).
- [ ] Min, max and regen derive through one Modifier delta per stat that replaces the Effect delta.
- [ ] The save holds the Modifier ledger in place of the Effect ledger; save and load keep copies with the same time left. No conversion from the unreleased Effect ledger is written.
- [ ] The Turn Landing's recording port shows the Modifier settle in the Effect settle's place, in the live turn and the stat re-roll.
- [ ] `CONTEXT.md` gains **Modifier**; Effect and Effect Copy point at it.
- [ ] Changelog fragment written.
