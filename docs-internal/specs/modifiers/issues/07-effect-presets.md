# 07: Effect Presets

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/modifiers/spec.md` (Applying named Effects: Presets)

Model rationale: a contained editor feature over shapes ticket 02 settles.

## What to build

The Effects tab's + menu offers Damage over Time, Heal over Time, Stat Buff, Stat Debuff, Instant Damage and Instant Heal beside a blank Effect. Each asks which stat it acts on, then creates an ordinary Effect with the matching rows and duration. No type is stored; every field stays editable.

## Acceptance criteria

- [ ] The + menu lists the six presets and a blank Effect.
- [ ] Each preset asks for a stat and creates an Effect with the right rows: Damage over Time negative regen, Heal over Time positive regen, Stat Buff and Stat Debuff timed value rows, Instant Damage and Instant Heal Instant value rows.
- [ ] The created Effect stores no preset type and edits like any other.
- [ ] Preset names and hints pass the copy sweep.
- [ ] The Effects user doc lists the presets.
- [ ] Changelog fragment written.
