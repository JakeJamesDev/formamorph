# 04: Keep Mine Carries Blueprints

Status: ready-for-human
Blocked by: 01, 02
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk, migration and world content: it converts the previous world and writes carried parts into worlds players already have. A wrong folder gives a part to the author's whole cast (the review's blocker).

**What to build:** an entity kept or unlinked in a world update keeps its linked traits and stats, and the placeholder values it copies (spec: "What a Keep carries", D3, D4, and the World update caller). The author's entities do not change because of it.

**Shared pieces this ticket owns:** the Keep arrival and the walk that follows references. Ticket 05 extends the walk.

- [x] The failing tests come first for the spec's Reproduce first items 5 (linked traits and stats) and 6. If one does not reproduce, the ticket records it and drops that fix. (both reproduced: `worldUpdateReview.test.ts` "brings the linked Blueprint trait and stat, and the Blueprint a Copy reads" failed on all three before the build)
- [x] The world update calls the module with one Keep for each protected copy. The media tests from commit 853160000 move to the table with the same assertions. (`keepInstalledCopies` is a thin caller of `applyArrivals`; the media tests are in `keep.test.ts`, "the media a kept copy shows")
- [x] The previous world is converted to its current form on a copy first. A world stored with the old trait shape keeps its links, and the conversion does not change the stored original. (`useDownloadCoordinator.test.tsx` "keeps what a kept copy uses from a world stored in the old trait shape, and leaves that world as it was")
- [x] A kept entity keeps its linked Blueprint traits, stats and groups, with everything inside a linked group, and the Blueprint of each Copy. (`keep.test.ts` table: copy, linkedTrait, linkedStat, linkedGroup, on keep and unlink)
- [x] The walk follows Blueprint and shared placeholders in text, group text, values and pins, on the entity, its own traits and stats, Link Overrides and each carried Blueprint. A kept dictionary brings its shared placeholders, as today. (`keep.test.ts` "the walk from a kept entity", exact id lists)
- [x] When the new version has a part with the same id, that part stands, stays in its place, and the walk stops there. (`keep.test.ts` "leaves the author's part…", "…group…", "…stat and Blueprint placeholder with the same id as they are")
- [x] A carried Blueprint keeps its folder only when that folder is carried too. Otherwise it goes to the top of Blueprints. No author entity that links a folder gains a carried part. (`keep.test.ts` "puts a trait at the top of Blueprints…" and "puts a linked inner group at the top…")
- [x] A linked trait whose old folder left Blueprints is still a Blueprint after the update. The Link survives a load, and the player is not offered the trait. (`keep.test.ts` test of that name, through `migrateWorld` and `offeredWorldTraits`)
- [x] A new version with no Blueprints folder of a kind gets the previous one. One with a folder under another id uses that one. (`keep.test.ts` table, "uses the Blueprints folders the new version has", and the fresh-id case)
- [x] A carried shared placeholder keeps its folder only when the new version has it outside Blueprints. (`keep.test.ts` "a shared placeholder …", three cases)
- [x] Conditions, scripts, Global Stats, Global Traits, items and locations are not followed. (`keep.test.ts` "follows no Condition, script, …"; a Keep writes no item or location list)
- [x] The kept text does not change. Nothing that no kept copy uses comes back. (each walk case compares the kept entity and the exact id lists)
- [x] The same update applied twice, with the first result as the previous world, gives the same world. Two kept entities that use one Blueprint bring it once. (`keep.test.ts` "gives the same world when the same update runs again…" and "brings a Blueprint two kept entities use once")
- [x] Unlink gives the same result as Keep Mine, without the link record. (`keep.test.ts` test of that name)
- [x] The Linked Content help page says what a kept copy brings. A changelog fragment covers it. (Updates tab and `docs/LinkedContent.md`, "Update This World"; fragment `world-arrival-04.md`)

Out of this ticket: Skills, Effects and Bodies. A carried row that names one keeps its raw id until ticket 05.

## Landed

Reviewed by two agents (standards, spec) against `Base:`. Each guard was checked by putting its bug back: the tests failed each time.

What the review changed:

- A linked Blueprint stat comes back even when another entity of the new version owns a stat with its id. Remove Blueprints makes that case, and a Link reads the world's stats only.
- The Blueprint side of a Link Override is a snapshot. Its Pins no longer bring placeholders back.
- A carried trait, stat or group shows after the author's parts in the same folder. The tree sorts by `order`, so the end of the list was not enough.

Not applied: an Override on a part the author deleted from a linked group is still followed. The spec's table follows a Link's Overrides with no condition.

**Seen, not changed**

- Two kept entities that pick one Avatar, where the new version has another file under its id, each store a copy of the file.
- `keep.ts` and `withStores` in `add.ts` write the changed Media List and Avatar store in the same way. Ticket 03 holds `add.ts`.

**Not verified**

- The update was not run in the app. The tests drive the coordinator and the module.

**For you**

- Update a world and keep an entity that links a Blueprint trait or stat the new version removed. The entity still has it, and it is last in Blueprints.
- Linked Content help, Updates tab: the new list of what a kept copy brings.
