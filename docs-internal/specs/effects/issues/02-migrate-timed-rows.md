# 02: Migrate Timed After Use Rows

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/effects/spec.md` (World shape migration, Save shape)

Model rationale: migrates shipped world and save data (timed rows shipped in v3.6.0); a mistake breaks real playthroughs.

## What to build

Every item's timed After Use rows become Effects on load. Rows sharing a duration group into one Effect named after the item (with a duration suffix when an item has more than one group), Refresh mode, visible, told to the narrator. The item gets an apply-Effect row in their place. Permanent After Use rows stay on the item. Migrated ids derive from the item id and the group. A save with running timed rows loads them as Effect Copies with the same end time and value deltas. The item settle drops its timed path. Emberwatch, the one bundled world with timed rows, is migrated in place.

## Acceptance criteria

- [x] `migrateWorld` turns timed After Use rows into Effects with stable ids; running it twice gives the same world; permanent rows stay. (`effectMigration.test.ts`, "migrateWorld moves timed After Use rows into Effects")
- [x] A save holding a running timed row loads into an Effect Copy with the same end time and deltas; a turn later the stat is where the old code would have put it. (`effectMigration.test.ts`, "convertTimedRows": numbers recorded from the 3.9.0 code before the change; `GameplayContext.itemInstances.test.tsx` through `loadGame`)
- [x] The item settle no longer owns timed rows; its other timings pass their existing tests unchanged. (`src/lib/inventory` suites green; the timed cases in `consume.test.ts` now run through the migration and Effects)
- [x] emberwatch, slime, sugarscape and veilwood are migrated through the `bundled-worlds` skill and match migration output; each loads and its items still apply their boosts. (`bundledEffects.test.ts`. Only emberwatch had timed rows; the other three needed no change)
- [x] The Inventory tab's Effects section shows the same rows as before for a migrated world. (`consume.test.ts` panel-list case; DOM read on the `items` fixture: "Healing Tonic · Vigor +2 · 2 h left")
- [x] `docs/World-Editor-Items.md` describes After Use applying an Effect instead of timed rows.
- [x] Changelog fragment written.

## Landed

**Not verified**

- None.

**For you**

- Load a 3.9.0 save of emberwatch with Ember Ash Tea or Maelis's Ward Scroll running: the Inventory tab's Effects list shows it with the same time left, and it ends on time.
- Changed behavior: removing an item from a world no longer ends its running boost early. The Effect is its own entry, so its copy ends on its own time.
- Review leftovers, named and not built: `loadGame` has grown to ten positional parameters (an options object is due), and `TimedEffectView` still carries the old "timed" name and `itemName` / `effect` fields for Effect Copies.
- Changed behavior: a trait that a timed row granted now logs "Trait switched off: Hasted" without "(by Haste Tonic)". The "Haste Tonic ended" line comes before it.
