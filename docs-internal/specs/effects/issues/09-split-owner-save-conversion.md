# 09: Split-Owner Save Conversion

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/effects/spec.md` (Save shape, R18)

Model rationale: a small change to shipped-save conversion; the hard part is proving which saves reach it.

## What to build

A 3.9.0 save stored the player's timed stat rows under the entity that holds stats, and timed trait rows under the trait tree's owner. When those differ, the save conversion makes one Effect Copy per holder, so one boost becomes two copies on two holders. R18 says the whole group goes on the stat owner. The conversion maps each player entry to the stat owner first, then groups.

## Acceptance criteria

- [x] A test with a save whose player stat owner and tree owner differ: one group of timed stat and trait rows becomes one copy on the stat owner, with the latest end time and merged deltas. `effectMigration.test.ts` "makes one copy on the stat owner…".
- [x] The trait still holds on the tree owner while the copy runs, and ends with it. `effectMigration.test.ts` "holds the trait on the tree owner…"; live play in `settle.effects.test.ts` "puts the copy on the stat owner and holds the trait on the tree owner…" (spec session ruling on R4).
- [x] The test fails with the old grouping reinstated. Mutation run: the old grouping turns "makes one copy…" red; holder-only trait holds turn both trait tests red.
- [x] The Landed section says whether any bundled world reaches this case (a persona whose stat owner differs from its tree owner, with a timed trait row). Scanned the v3.9.0 worlds; see Landed.
- [ ] Changelog fragment written, folded into the Effects migration entry.

## Landed

- **Bundled worlds:** none reach the split case. In v3.9.0 only Emberwatch has a timed After Use trait row (Maelis's Ward Scroll → Arcane Ward). Arcane Ward sits in a Blueprint group that no played entity links, and the Custom Persona entity Wanderer has no stats or traits. A split needs a library persona beside a Custom Persona entity.
- **Also changed (spec session ruling on R4):** an Effect Copy on a played entity holds its trait rows on the played entity whose tree has the trait, in live play too. The Inventory tab names that trait through the same owner (`effectTraitOwnerOf`).

**Not verified**

- Changelog fragment "folded into the Effects migration entry": a fragment can only add an entry, so it lands as its own line under the Effects group. close-spec can fold it into the migration line if wanted.

**For you**

- Play a library persona with a Custom Persona that holds the stats, use an item whose Effect gives a trait from the persona's own list, and check the Inventory tab names the trait and it switches off when the Effect ends.
