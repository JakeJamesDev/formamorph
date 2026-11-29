# 08: Effect Script Renames And Clock Parity

Status: ready-for-agent
Blocked by: 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/effects/spec.md` (Script surface, R14, R28, R31)

Model rationale: the rename and Find All Uses code is wide, and the parity edge sits in the Turn Commit order.

## What to build

Effect scripts take part in renames and Find All Uses like every other script home. Renaming a stat, trait or Effect rewrites the code inside Effect scripts that names it, and Find All Uses lists those scripts. A re-roll also matches the live turn when an After the AI script changes the turn's minutes. Both use the turn's final end time.

## Acceptance criteria

- [ ] Renaming a stat, a trait or an Effect rewrites each Effect script that names it. One test per kind.
- [ ] Find All Uses lists Effect scripts that name a stat, trait or Effect, and opens the Effect when its row is clicked.
- [ ] When an After the AI script changes the turn's minutes, copies applied after the narration (Inventory pass, During AI Output, After the AI) end relative to the final end time in the live turn, as they do in the re-roll. A parity test covers it.
- [ ] Changelog fragment written.
