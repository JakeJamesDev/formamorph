# 02: Migrate Timed After Use Rows

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/effects/spec.md` (World shape migration, Save shape)

Model rationale: migrates shipped world and save data (timed rows shipped in v3.6.0); a mistake breaks real playthroughs.

## What to build

Every item's timed After Use rows become Effects on load. Rows sharing a duration group into one Effect named after the item (with a duration suffix when an item has more than one group), Refresh mode, visible, told to the narrator. The item gets an apply-Effect row in their place. Permanent After Use rows stay on the item. Migrated ids derive from the item id and the group. A save with running timed rows loads them as Effect Copies with the same end time and value deltas. The item settle drops its timed path. The four bundled worlds with timed rows are migrated in place.

## Acceptance criteria

- [ ] `migrateWorld` turns timed After Use rows into Effects with stable ids; running it twice gives the same world; permanent rows stay.
- [ ] A save holding a running timed row loads into an Effect Copy with the same end time and deltas; a turn later the stat is where the old code would have put it.
- [ ] The item settle no longer owns timed rows; its other timings pass their existing tests unchanged.
- [ ] emberwatch, slime, sugarscape and veilwood are migrated through the `bundled-worlds` skill and match migration output; each loads and its items still apply their boosts.
- [ ] The Inventory tab's Effects section shows the same rows as before for a migrated world.
- [ ] `docs/World-Editor-Items.md` describes After Use applying an Effect instead of timed rows.
- [ ] Changelog fragment written.
