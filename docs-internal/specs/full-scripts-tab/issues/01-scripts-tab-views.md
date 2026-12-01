# 01: Scripts Tab Views

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: restructures the Scripts tab adapter and changes two shared components (the tree scaffold and the animated toggle group) that other tabs use.

## What to build

The Scripts tab switches between four views from one animated segmented control with icons, per the prototype's variant C (the spec's Prototype section; branch `prototype/scripts-tab`). The control fills the list panel's width. **Turn** shows the five turn Timings as compact folder group rows, in run order, with today's drag inside one Timing. **Owners** groups today's homes (World, Stats, Traits, Entities, Blueprints) by kind in tab order, then by owner, with each row's Timing as its meta; nothing drags there. **Each Turn** and **Items** exist as segments and show their empty state until ticket 02 fills them. The view choice persists per device the same way the Media tab's grouping does.

This ticket owns two shared-component options that later tickets reuse: the tree scaffold's option that leaves no grip slot (for chevron rows, or for every row), with tree guides under the group chevrons, and the animated toggle group's `fill` option.

## Acceptance criteria

- [ ] The segmented control shows Turn, Each Turn, Items and Owners with icons, fills the list panel's width, and slides its pill on select.
- [ ] Selecting a segment never moves or resizes any segment (measured at the realistic width across all four selections).
- [ ] Turn lists the five turn Timings as compact folder group rows with counts, in run order; a drag inside one Timing still writes `order`, and a drag across Timings is still refused.
- [ ] Group rows leave no grip slot, and the tree guides sit under their chevrons (measured).
- [ ] Owners groups by kind in tab order, then by owner; an entity's own stats' and traits' Scripts sit under that entity; rows show their Timing; no row has a grip or a grip slot.
- [ ] The view choice survives a remount and lives in a per-device key, never in the world.
- [ ] Selection, search, Collapse All, Find All Uses and Formaquestion Insert work as before in every view.
- [ ] The tree option and the `fill` option are proved by tests, and a guard is proved to bite.
- [ ] The tab's empty-selection hint describes the four views; copy passes the Writing Guide, segment labels included.
- [ ] ScriptsGuide's Scripts tab section follows; Design-System.md notes the no-grip group rows and the filled segmented control, with showcase routes.
- [ ] Frames: `.scratch/frames/scripts-tab-turn-dark-1280.png`, `.scratch/frames/scripts-tab-owners-light-1280.png`, on a world with world, stat, trait and entity Scripts.
- [ ] Changelog fragment written.

For you: the four segments and the compact groups on a real world (Emberwatch), both themes.
