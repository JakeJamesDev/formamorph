# 02: Item, Effect and Tool Scripts in the Tab

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: extends the Script entry list and the Script write path to two new homes, with undo Steps and history frames to keep right.

## What to build

The Scripts tab lists every Script home. **Items** shows the five item Timings as compact groups, each with one subgroup per item and the item's Scripts under it. **Each Turn** lists every Effect's Each Turn scripts in run order. **Turn** shows each World Tool's Script handler pinned at the top of its Timing (call → Before the AI, output → During AI Output, after → After the AI), with no grip. **Owners** gains Items, Effects and Tools groups. Selecting any of these rows edits its code in place in the detail pane, with a footer that opens its owner (Q12 for Tools). No new drags: ordering lands in tickets 03 and 04.

This ticket owns the Script write path for item and Effect homes, which tickets 03, 04 and 05 use.

## Acceptance criteria

- [ ] Items lists item Timings, then items, then their Scripts; empty Timings show their count of 0.
- [ ] Each Turn lists every Effect's Each Turn scripts in today's run order.
- [ ] A World Tool with a Script handler shows pinned at the top of its Timing in Turn, with a pin icon and no grip, and under Tools in Owners.
- [ ] Selecting an item, Effect or Tool row edits its code in place; each edit is one undo Step and Reveal Origin finds it.
- [ ] Each footer opens the item, Effect or Tool in its own tab with the Script revealed.
- [ ] Search finds Scripts of every home; Collapse All covers the new groups.
- [ ] An outside selection (Find All Uses, a footer, Insert) of an item or Effect Script opens Items or Each Turn, where ticket 01 falls back to Turn; Find All Uses and Insert are tested in each view.
- [ ] The T01-4 hints show only for a world with no item or Effect Scripts.
- [ ] Item, Effect and Tool rows never drag in this ticket; a drag on one is refused with the existing notice.
- [ ] Tests through the World Editor bench cover each line above, and a guard is proved to bite.
- [ ] ScriptsGuide and World-Editor-Items, World-Editor-Effects and the Tools doc mention the Scripts tab where they name script editing.
- [ ] Frames: `.scratch/frames/scripts-tab-items-dark-1280.png`, `.scratch/frames/scripts-tab-each-turn-light-1280.png`.
- [ ] Changelog fragment written.

For you: editing an item's When Used script from the Scripts tab on Emberwatch.
