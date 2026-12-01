# 03: Stat Availability Migrates to the Stat

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: a migration of a shipped shape with edge cases, plus removals across several editors.

## What to build

Stat availability has one home: the stat's Enabled gate from ticket 02. `migrateWorld` turns each stat's `enabled: false` and every trait's and Option value's `statToggles` into Enabled rows, idempotently, by the spec's Migration rules. The old fields leave the world shape, the live-stat pass reads only the gate, and Stat Availability leaves every editor that shows it (the trait panel, the Option value editor, and the Blueprint and persona surfaces).

## Acceptance criteria

- [x] Migration table tests: default-off with on toggles, default-on with off toggles, mixed, Option toggles, a default-off stat with no on toggles (stays off), and idempotence on a migrated world. `statToggleMigration.test.ts`; seven reinstated bugs each turned it red; 97.8 % line coverage.
- [x] A stat that two traits fought over migrates as on, as the spec accepts. `statToggleMigration.test.ts`, both default-on and default-off, read through the real gate.
- [x] Every bundled world loads with the same live stats before and after, checked by a test. `statToggleMigration.test.ts` "every bundled world" (old toggle rules vs. migrated gates, no trait and each trait alone); `rampageWorld.test.ts` reads Berserk through its migrated gate.
- [x] `enabled` on stats and `statToggles` on traits and Option values are gone from the types, editors and importers; format 15's migration step and signal cover the change. Typecheck; `entityFile.test.ts`, `EntityStorageService.test.ts`, `version.test.ts`; the stat Link override signal in `statToggleMigration.test.ts`.
- [x] No editor shows Stat Availability. `TraitManager.panelTabs.test.tsx`, `WorldEditor.optionStatRows.test.tsx`, `StatManager.enabledGate.test.tsx`; frame below.
- [x] World-Editor-Traits, World-Editor-Options, World-Editor-Blueprints, Persona-Authoring and WorldFormat drop Stat Availability; CONTEXT.md drops it. Grep of `docs/` and CONTEXT.md.
- [x] Changelog fragment written. `docs-internal/changelog.d/modifier-sentences-03.md`.

## Landed

**Not verified**
- Nothing in the list above.
- The game was not played live. Paged-back turns, the opening, Enter World pins, the Test Bench lens and the Formaquestion Player View now read stat gates; tests cover each, with no playthrough.

**Notes for review**
- Saves: a saved stat or trait copy no longer carries `enabled` or `statToggles`, and saved runtime characters migrate on load. Recorded as an additive save change; the spec says saves do not change.
- An owned Option toggle on a linked stat lands on that Link's override; with no override it drops, since the shared Blueprint stat would move every holder.
- Two Test Bench rules went with the fields: a trait toggle naming a missing stat, and a stat disabled forever.
- Mid-turn, a trait a script switches on no longer turns a gated stat on until the next commit (ticket 02 ruling); `statCodeTurn.chain.test.ts` re-expected.

**For you**
- Open a world you built with Stat Availability and check that the stats' Enabled rows read as you meant.
- Rampage's Berserk stat after migration: `.scratch/modifier-sentences-03/frames/berserk-migrated-enabled-dark-800.jpg`
