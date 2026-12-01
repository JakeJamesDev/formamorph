# 05: Add Script Drill-In Menu

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Model rationale: assembles a menu from the Openings + menu's existing parts and the write path from ticket 02.

## What to build

The Scripts tab's + menu drills in like the Openings + menu (Q8/Q9): kind (World, Stat, Trait, Item, Effect), then owner, then Timing. World skips the owner level. Stat and Trait list global ones and each entity's own one level down. The Timing level lists only the Timings that home has. A pick adds the Script at the end of its Timing, selects it and focuses its box. Tools stay out.

## Acceptance criteria

- [ ] The + menu shows World, Stat, Trait, Item and Effect, each drilling in with a Back row, as the Openings + menu does.
- [ ] Stat and Trait drill-ins list global records and, one level down, each entity's own.
- [ ] The Timing level lists the turn Timings for World, Stat and Trait, the item Timings for Item, and Each Turn for Effect.
- [ ] A pick adds one Script to that home, last in its Timing, as one undo Step, then selects it and focuses its box.
- [ ] A kind or owner with nothing to pick is disabled, as in the Openings menu.
- [ ] Bench tests cover a pick of each kind, and a guard is proved to bite.
- [ ] ScriptsGuide's "add a world script" text covers every kind.
- [ ] Changelog fragment written.
