# 05: Body as a Modifier

Status: ready-for-human
Blocked by: 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/modifiers/spec.md` (Model: Body)

Model rationale: one new Modifier target with a resolution rule and a trait Body row migration.

## What to build

Items, traits and Effects can each carry a Body row. The most recent Body Modifier in force wins; when it ends, the next most recent wins; with none, the base Body. A trait's Body row migrates into this. Instances that no longer fit the Body still unequip as today.

## Acceptance criteria

- [x] The shared row list offers a Body row on items, traits and Effects. `TraitManager.test` "the Body row", `EffectManager.test` "Body rows on items and Effects" (items per When; Effects keep their own editor per ruling Q-d); frames below.
- [x] The Modifier settle resolves the Body by most recent in force, with fallback to the next and then to the base. Tested directly. `settle.bodies.test` "Body Modifiers from items and Effects" (traits, items, Effects, renewals, timed and Instant rows); 14 guards mutation-tested.
- [x] `migrateWorld` moves trait Body rows into Modifier rows; twice gives the same result. `traitRowMigration.test` Body describe, Link overrides included; save `traitsOn` → `sourcesOn` tested beside it.
- [x] An Effect with a Body row changes the Body while it holds and restores the prior Body when it ends; misfit instances unequip. `settle.bodies.test` "changes the Body while an Effect with a Body row holds…", through the commit expiry step.
- [x] The Body user doc describes Body rows on items and Effects. `docs/World-Editor-Traits.md` Body, `World-Editor-Items.md` Effects, `World-Editor-Effects.md` Changes.
- [x] Changelog fragment written. `docs-internal/changelog.d/modifiers-05.md`.
- [x] Response carries the export-shape reminder.

## Landed

**Not verified**

- Every acceptance box is ticked. Not covered: an entity with no stats never gets an Instant First Obtain Body row, since First Obtain waits for the owner's stats (existing rule for stat rows).
- Follow-up: a library entity's Link override, converted off-world, now takes its original's Body row when it binds to a world (`portableTraits.test` "a library entity's Link override, converted off-world"). Rule: a rows override with no Body row on either side gains the original's on both.
- Between an Effect's expiry and the settle that follows it in the same commit, the panel still reads the ended Body for that moment.

**For you**

- A trait, an item and an Effect each with a Body row, in play: equip, use and apply them in different orders, and watch the newest win and the older one take over when it ends. World Editor → Traits → Stats, Items → Effects, Combat → Effect → Changes.
- Frames: `.scratch/modifiers-05/frames/trait-body-row-dark-800.jpg`, `.scratch/modifiers-05/frames/item-body-rows-dark-800.jpg`, `.scratch/modifiers-05/frames/effect-body-row-dark-800.jpg`.
