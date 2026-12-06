# 05: Give Save Copies The Save Form

Status: ready-for-human
Blocked by: 03, 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: save shape and a migration on every snapshot of every load. A rebuilt snapshot or a made-up routine passes the gates when no fixture holds the old copy.

## What to build

A character copy inside a save loads in the current form (Q16). A save function in the migration module runs the entity entry without the routine step on each copy.

- The copies are bound to a world: a runtime character, a Library character picked at Enter World, or a follower taken from a world entity. The lone routine step would invent a kind for one, so it does not run.
- The function keeps the reference when nothing changes. A snapshot that needs no migration is returned as it is, so a load does not rebuild every stored turn.
- The save load runs the dictionary entry from ticket 06 on the Library books inside a save (Q26). It keeps the reference when nothing changes.

Ticket 01 found the fault this fixes. A save from 2.2.2 to 2.15.2 can hold a Library character copy and a Library book whose carried placeholders are in the old string form. Play reads them as empty text. The entry's placeholder conversion repairs the copy; the dictionary entry repairs the book. Ticket 01's Landed section has the probes.

> ⚠️ **Export-shape reminder.** An old save that is loaded and saved again now writes its character copies in the current form. The save's stamped format is computed from the entities inside it, so it can rise on that write. Say so in the landing message and in the Landed section.

## Acceptance criteria

- [x] The save load calls the save function and imports no single entity step. `migrateSnapshotModifierRows` calls `migrateSaveEntity`; all three load paths reach it (spec review traced `migrateSave`, `migrateLegacySaveState`, GameplayContext's raw path).
- [x] A snapshot whose copies are current comes back as the same object; the test fails when a step spreads without need. `src/lib/libraryMigration.save.test.ts` "keeps a current follower copy…" (Q30 fixture: `mediaId` images, a kind, a routine); a planted spread turns it red.
- [x] A follower copy with several locations and no kind keeps its locations and gets no routine. "keeps the locations of a follower copy…"; red with the routine step put back.
- [x] A copy with old trait rows and old stat toggles migrates as it does today; the existing save migration tests pass unedited. 13 migration test files, 155 tests, no test edited; the gates' affected tests passed.
- [x] A test loads an old-shape save, takes the format the save stamp would get on the next write, and records it. The Landed section states the before and after values. "rises from 7 to 12…".
- [x] The Landed section carries the export-shape reminder. See below.
- [x] A 2.15-shaped save with a Library character copy and a Library book, each with string-form carried placeholders, loads with both converted; text that uses the placeholder resolves to a value in a sandbox or prompt read. The test fails when either conversion is removed. "string-form carried placeholders in a 2.15 save", resolved through `libraryPlaceholderSet` and `resolvePlaceholders`; each half red with its conversion removed.
- [x] A save whose books are current returns the same book objects. "keep their objects and their list when current"; red under the old per-book spread.
- [x] A changelog fragment under Fixed states the fix for a player with an old save. `docs-internal/changelog.d/library-migration-05.md`.

For you: load a save from 3.4 to 3.6 that has a follower, and check the follower is where it was and the save still loads after you save it again.

## Landed

> ⚠️ **Export-shape reminder.** An old save that is loaded and saved again now writes its character copies in the current form. A 3.4 save with a follower copy stamps save format **7 before, 12 after**. The rise comes from the copy's stat bindings, which become `{ name }` records (the 3.7.0 "stat binding objects" signal). Without the routine step left out, it would be 13.

**Not verified**

- None.

**For you**

- load a save from 3.4 to 3.6 that has a follower, and check the follower is where it was and the save still loads after you save it again.

Notes:
- `migrateSaveEntity` and `migrateLibraryEntity` share one `entityEntry` factory in `src/lib/version.ts`; only the step list differs.
- A save's book with a missing or null entry list still reads as empty, as before.
- Converted value ids differ per snapshot. Rolls store the value text (`src/lib/placeholders.ts:725`), so no roll is lost.
