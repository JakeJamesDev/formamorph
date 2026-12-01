# 01: Scripts Tab Views

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: restructures the Scripts tab adapter and changes two shared components (the tree scaffold and the animated toggle group) that other tabs use.

## What to build

The Scripts tab switches between four views from one animated segmented control with icons, per the prototype's variant C (the spec's Prototype section; branch `prototype/scripts-tab`). The control fills the list panel's width. **Turn** shows the five turn Timings as compact folder group rows, in run order, with today's drag inside one Timing. **Owners** groups today's homes (World, Stats, Traits, Entities, Blueprints) by kind in tab order, then by owner, with each row's Timing as its meta; nothing drags there. **Each Turn** and **Items** exist as segments and show their empty state until ticket 02 fills them. The view choice persists per device the same way the Media tab's grouping does.

This ticket owns two shared-component options that later tickets reuse: the tree scaffold's option that leaves no grip slot (for chevron rows, or for every row), with tree guides under the group chevrons, and the animated toggle group's `fill` option.

## Acceptance criteria

- [x] The segmented control shows Turn, Each Turn, Items and Owners with icons, fills the list panel's width, and slides its pill on select. (bench test "switches between Turn, Each Turn, Items and Owners"; DOM read: group 385px = panel 385px)
- [x] Selecting a segment never moves or resizes any segment (measured at the realistic width across all four selections). (DOM read at 1280: identical boxes for all four picks; `fill` test keeps widths across a pick)
- [x] Turn lists the five turn Timings as compact folder group rows with counts, in run order; a drag inside one Timing still writes `order`, and a drag across Timings is still refused. (bench tests "lists the turn timings as compact groups", "reorders within a timing", "snaps a drop across timings back")
- [x] Group rows leave no grip slot, and the tree guides sit under their chevrons (measured). (SortableTree "a gripless tree" tests; DOM read: guide x 233.8 vs chevron center 233.3)
- [x] Owners groups by kind in tab order, then by owner; an entity's own stats' and traits' Scripts sit under that entity; rows show their Timing; no row has a grip or a grip slot. (bench test "groups scripts by kind"; `scriptOwnerGroups` unit test covers link overrides. Per T01-7, only a named script's row shows its Timing: an unnamed one's label already ends in it)
- [x] The view choice survives a remount and lives in a per-device key, never in the world. (bench test "keeps the view choice"; `fm-scripts-view` survived a reload in the preview)
- [ ] Selection, search, Collapse All, Find All Uses and Formaquestion Insert work as before in every view.
- [x] The tree option and the `fill` option are proved by tests, and a guard is proved to bite. (dropping `fill` from the hook call and ignoring `guidesGripless` each turned a test red; so did removing the Turn switch and the entity owner rule)
- [x] The tab's empty-selection hint describes the four views; copy passes the Writing Guide, segment labels included. (checked against the guide: view names carry "view" on first mention, paragraphs of three sentences or fewer; labels kept)
- [x] ScriptsGuide's Scripts tab section follows; Design-System.md notes the no-grip group rows and the filled segmented control, with showcase routes. (`rich-lists` Gripless Group Rows and `collapsing-segmented` filled cell, both read in the preview)
- [x] Frames: `.scratch/frames/scripts-tab-turn-dark-1280.png`, `.scratch/frames/scripts-tab-owners-light-1280.png`, on a world with world, stat, trait and entity Scripts. (Emberwatch plus one stat and one entity Script)
- [x] Changelog fragment written.

For you: the four segments and the compact groups on a real world (Emberwatch), both themes.

## Landed

**Not verified**
- Selection, search, Collapse All, Find All Uses and Formaquestion Insert in every view: search and Collapse All are tested in Owners and Items; Find All Uses and Insert are tested in Turn only. They select through the same path, which opens Turn when Each Turn or Items cannot list the row.

**For you**
- The four segments and the compact groups on a real world (Emberwatch), both themes. Frames: `.scratch/full-scripts-tab-01/frames/scripts-tab-turn-dark-1280.png`, `.scratch/full-scripts-tab-01/frames/scripts-tab-owners-light-1280.png` (the Owners one is cropped by the Browser pane).
- Each Turn and Items show a one-line hint until ticket 02 (T01-4). It reads false on a world that has such scripts.
- Segment labels unchanged: Turn, Each Turn, Items, Owners pass the Writing Guide's label rules (T01-5).
