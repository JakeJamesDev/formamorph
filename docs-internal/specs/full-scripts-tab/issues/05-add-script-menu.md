# 05: Add Script Drill-In Menu

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Model rationale: assembles a menu from the Openings + menu's existing parts and the write path from ticket 02.

## What to build

The Scripts tab's + menu drills in like the Openings + menu (Q8/Q9): kind (World, Stat, Trait, Item, Effect), then owner, then Timing. World skips the owner level. Stat and Trait list global ones and each entity's own one level down. The Timing level lists only the Timings that home has. A pick adds the Script at the end of its Timing, selects it and focuses its box. Tools stay out.

## Acceptance criteria

- [x] The + menu shows World, Stat, Trait, Item and Effect, each drilling in with a Back row, as the Openings + menu does. (Bench: "goes back one level at a time"; DOM read on Emberwatch.)
- [x] Stat and Trait drill-ins list global records and, one level down, each entity's own. (Bench: the Stat and Trait list tests.)
- [x] The Timing level lists the turn Timings for World, Stat and Trait, the item Timings for Item, and Each Turn for Effect. (Bench: "offers the Timings of …".)
- [x] A pick adds one Script to that home, last in its Timing, as one undo Step, then selects it and focuses its box. (Bench: "adds a script to …", the renumber and no-order tests; headless Chromium showed focus in the code box.)
- [x] A kind or owner with nothing to pick is disabled, as in the Openings menu. (T05-2: a kind is disabled; an entity with nothing is left out. Bench: "disables a kind", the Stat list test.)
- [x] Bench tests cover a pick of each kind, and a guard is proved to bite. (Order writes on item/Effect adds and the stat type filter, each broken: 3 tests failed. The tab-order test failed before its fix.)
- [x] ScriptsGuide's "add a world script" text covers every kind. (Step 8.)
- [x] Changelog fragment written.

## Landed

Rulings T05-1 to T05-6 from the spec session apply:

- **T05-1:** Blueprint stats and traits, links and overrides are not listed. Stats are number and percentage only. Disabled stats are listed.
- **T05-2:** Global records come first, then a divider, then the entities with records of their own. An entity with nothing is left out.
- **T05-3:** The Timing level offers the Timings the home's own panel offers.
- **T05-4:** "Last in its Timing" means last in its home at that Timing for items and Effects. They append with no `order`, and no other script's `order` is written.
- **T05-5, T05-6:** The search text names the script. The tab opens the home's view; Owners stays.

**Not verified**

- Nothing.

**For you**

- The Stat list's divider and entity-icon rows are a new use of the Owner Flyout pattern, now described in the Design System: Scripts tab, + menu, Stat.
