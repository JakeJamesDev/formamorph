# 04: Trait Rows as Modifiers

Status: ready-for-agent
Blocked by: 01, 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Model, Authoring UI, Migration)

Model rationale: shipped trait shapes, Link Overrides and the trait switch's value records all migrate; many bundled worlds are affected.

## What to build

A trait's Stat Changes become the shared Modifier row list from ticket 03, without When headers. Trait rows hold while the trait holds. A Starting row becomes a held value Modifier and still reverses when the trait goes off. `target: 'global'` carries over; `interval` is dropped. Blueprint Link Overrides of stat changes override the new rows. Shipped worlds migrate and shipped saves convert the trait applied-value records.

## Acceptance criteria

- [ ] The trait editor uses the shared row list; a Link can override its rows.
- [ ] `migrateWorld` turns Stat Changes into Modifier rows, keeps `target: 'global'`, drops `interval`; twice gives the same result.
- [ ] A shipped save's trait applied-value records convert into the Modifier ledger; toggling a trait off after load reverses exactly what it moved.
- [ ] Min, max and regen from traits derive through the Modifier delta.
- [ ] Option starting rows stay Instant at game start and never reverse.
- [ ] Every bundled world with trait rows plays the same before and after (stats after a fixed sequence of turns and trait toggles match).
- [ ] The traits user doc describes the new list.
- [ ] Changelog fragment written.
- [ ] Response carries the export-shape reminder.
