# 05: Body as a Modifier

Status: ready-for-agent
Blocked by: 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/modifiers/spec.md` (Model: Body)

Model rationale: one new Modifier target with a resolution rule and a trait Body row migration.

## What to build

Items, traits and Effects can each carry a Body row. The most recent Body Modifier in force wins; when it ends, the next most recent wins; with none, the base Body. A trait's Body row migrates into this. Instances that no longer fit the Body still unequip as today.

## Acceptance criteria

- [ ] The shared row list offers a Body row on items, traits and Effects.
- [ ] The Modifier settle resolves the Body by most recent in force, with fallback to the next and then to the base. Tested directly.
- [ ] `migrateWorld` moves trait Body rows into Modifier rows; twice gives the same result.
- [ ] An Effect with a Body row changes the Body while it holds and restores the prior Body when it ends; misfit instances unequip.
- [ ] The Body user doc describes Body rows on items and Effects.
- [ ] Changelog fragment written.
- [ ] Response carries the export-shape reminder.
