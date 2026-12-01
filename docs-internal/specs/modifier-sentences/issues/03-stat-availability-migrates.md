# 03: Stat Availability Migrates to the Stat

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: a migration of a shipped shape with edge cases, plus removals across several editors.

## What to build

Stat availability has one home: the stat's Enabled gate from ticket 02. `migrateWorld` turns each stat's `enabled: false` and every trait's and Option value's `statToggles` into Enabled rows, idempotently, by the spec's Migration rules. The old fields leave the world shape, the live-stat pass reads only the gate, and Stat Availability leaves every editor that shows it (the trait panel, the Option value editor, and the Blueprint and persona surfaces).

## Acceptance criteria

- [ ] Migration table tests: default-off with on toggles, default-on with off toggles, mixed, Option toggles, a default-off stat with no on toggles (stays off), and idempotence on a migrated world.
- [ ] A stat that two traits fought over migrates as on, as the spec accepts.
- [ ] Every bundled world loads with the same live stats before and after, checked by a test.
- [ ] `enabled` on stats and `statToggles` on traits and Option values are gone from the types, editors and importers; format 15's migration step and signal cover the change.
- [ ] No editor shows Stat Availability.
- [ ] World-Editor-Traits, World-Editor-Options, World-Editor-Blueprints, Persona-Authoring and WorldFormat drop Stat Availability; CONTEXT.md drops it.
- [ ] Changelog fragment written.

For you: open a world you built with Stat Availability and check that the stats' Enabled rows read as you meant.
