# 04: Trait Rows as Modifiers

Status: ready-for-human
Blocked by: 01, 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Model, Authoring UI, Migration)

Model rationale: shipped trait shapes, Link Overrides and the trait switch's value records all migrate; many bundled worlds are affected.

## What to build

A trait's Stat Changes become the shared Modifier row list from ticket 03, without When headers. Trait rows hold while the trait holds. A Starting row becomes a held value Modifier and still reverses when the trait goes off. `target: 'global'` carries over; `interval` is dropped. Blueprint Link Overrides of stat changes override the new rows. Shipped worlds migrate and shipped saves convert the trait applied-value records.

## Acceptance criteria

- [x] The trait editor uses the shared row list; a Link can override its rows. (TraitManager renders `ModifierRowsEditor` with stat rows only; DOM read and frame on drone's Assault Frame; `blueprints.test` and `owners.linkOverrides.test` override `modifiers`.)
- [x] `migrateWorld` turns Stat Changes into Modifier rows, keeps `target: 'global'`, drops `interval`; twice gives the same result. (`traitRowMigration.test`, `version.test` global-target cases.)
- [x] A shipped save's trait applied-value records convert into the Modifier ledger; toggling a trait off after load reverses exactly what it moved. (`traitRowMigration.test` "a shipped save's trait records": a +5 row that moved 3 gives back 3; `globalSaveFields.test`.)
- [x] Min, max and regen from traits derive through the Modifier delta. (`modifierDelta.test`: a trait's rows and a stat's `modifierDelta` sum through `addBoundDeltas`.)
- [x] Option starting rows stay Instant at game start and never reverse. (`traitRuntime.optionRows.test` "never applies a starting row again" and the start cases.)
- [x] Every bundled world with trait rows plays the same before and after (stats after a fixed sequence of turns and trait toggles match). (`bundledTraitPlay.test` against numbers recorded from the base engine on the shipped files; dropping value or regen rows turns it red.)
- [x] The traits user doc describes the new list. (`docs/World-Editor-Traits.md`, the `worldEditor.statChanges` help topic, `docs/WorldFormat.md` Trait Rows.)
- [x] Changelog fragment written. (`docs-internal/changelog.d/modifiers-04.md`.)
- [x] Response carries the export-shape reminder. (Landing report.)

## Landed

**Not verified**
- None.

**For you**
- A trait's **Stats** tab in the World Editor: **Stat Changes** is now the item-style row list with **Add Stat** (stat, Value/Min/Max/Regen, amount). Frame: `.scratch/modifiers-04/frames/trait-rows-editor-dark-800.jpg`.
- ⚠️ Export shape: worlds change (a trait's `statChanges` become `modifiers` rows; a Link's `statChanges` override becomes `modifiers`), and saves change (`appliedTraitValues` goes; trait records are `trait` copies in `modifiers`, the global stats under the empty holder). Still format 15; entity cards with trait rows are entity format 13. Shipped worlds, cards, library entities and saves convert on load.
- The server's format detector port shares `src/lib/__fixtures__/world-formats.json` and `entity-formats.json`, which gain the "Trait Modifier Rows" signal (any trait with a `modifiers` list).
- The help search vectors predate the new traits help text.
- Prompt probe scripts under `testing/baseline/harness/` and the baseline worlds still hold `statChanges`; the worlds load through `migrateWorld`, but a probe that reads raw trait rows would need updating.
