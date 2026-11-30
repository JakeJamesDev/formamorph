# 07: Effect Presets

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/modifiers/spec.md` (Applying named Effects: Presets)

Model rationale: a contained editor feature over shapes ticket 02 settles.

## What to build

The Effects tab's + menu offers Damage over Time, Heal over Time, Stat Buff, Stat Debuff, Instant Damage and Instant Heal beside a blank Effect. Each asks which stat it acts on, then creates an ordinary Effect with the matching rows and duration. No type is stored; every field stays editable.

## Acceptance criteria

- [x] The + menu lists the six presets and a blank Effect. `EffectsAddMenu.test.tsx` "lists a blank Effect…"; live frame.
- [x] Each preset asks for a stat and creates an Effect with the right rows: Damage over Time negative regen, Heal over Time positive regen, Stat Buff and Stat Debuff timed value rows, Instant Damage and Instant Heal Instant value rows. "creates %s on the picked stat…" (six cases); five reinstated bugs each turned a test red.
- [x] The created Effect stores no preset type and edits like any other. `toStrictEqual` against a blank Effect; "edits a preset Effect like any other".
- [x] Preset names and hints pass the copy sweep. `copy:sweep` on the two new files: 0 notices. Menu rows carry no hint (spec ruling).
- [x] The Effects user doc lists the presets. `docs/World-Editor-Effects.md` Presets.
- [x] Changelog fragment written. `docs-internal/changelog.d/modifiers-07.md`.

## Landed

**Not verified**
- Nothing unticked. The live check ran in dark theme at 1440 wide only, not at mobile width or in light theme.

**For you**
- The **+** menu on the World Editor's Effects tab, now a menu in Simple mode too: `.scratch/modifiers-07/frames/effects-add-menu-dark-1440.jpg`.
- The stat step and its small entity headings: `.scratch/modifiers-07/frames/effects-preset-stat-level-dark-1440.jpg`.
- The preset amounts: 1 per hour for damage and healing over time, 5 for the others.
