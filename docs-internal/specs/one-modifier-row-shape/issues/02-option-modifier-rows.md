# 02: Option Modifier Rows

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Model rationale: a released shape with a real migration, behind an editor that already draws the sentences.

## What to build

An Option value stores `modifiers`: stat Modifier rows with an optional owner entity. A Boolean Option stores `onModifiers` and `offModifiers`. The old stat change fields and type leave the Option shape, and the editor hands its rows to the sentence directly, keyed by row id, with no mapping. The editor, the Enter World dialog and the World Options tab look and act as before.

Worlds from 3.9.0 and earlier convert on import and on load. The rules are in the spec's "Options" section: types map to facets, the owner stays, `interval` and `target` drop, an untyped change drops, row ids are stable.

## Acceptance criteria

- [ ] Option sentences read, add, edit and remove as before, with the Starting Value label and "Owner: Stat"; write-back is in the new shape.
- [ ] The adapter between stat changes and sentence rows, and the stored field name overrides, are gone.
- [ ] Migration table tests: each type, an owner, an untyped change, a choice value, both Boolean states, idempotence.
- [ ] A 3.9.0 world's Options give the same starting values, bounds and regen after conversion; a switch during play still never moves a starting value.
- [ ] The player's row lists read as before, except an untyped change, which is gone.
- [ ] Undo, search and Find All Uses land on the right Option row.
- [ ] Format 15 gains an Option Modifier rows signal, and the world type decision record covers it.
- [ ] Dev fixtures and test fixtures hold the new shape; the old one stays only in migration inputs.
- [ ] World-Editor-Options and WorldFormat, with its list of older forms, follow; the wiki pages are re-embedded or named in Landed.
- [ ] New guards proved to bite.
- [ ] A changelog fragment covers the world conversion.
- [ ] The final message states the world export-shape change.

For you: pick another difficulty in a world made before this change and check that its stats move as they did.
