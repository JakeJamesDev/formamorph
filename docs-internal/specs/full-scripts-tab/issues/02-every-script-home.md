# 02: Item, Effect and Tool Scripts in the Tab

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: extends the Script entry list and the Script write path to two new homes, with undo Steps and history frames to keep right.

## What to build

The Scripts tab lists every Script home. **Items** shows the five item Timings as compact groups, each with one subgroup per item and the item's Scripts under it. **Each Turn** lists every Effect's Each Turn scripts in run order. **Turn** shows each World Tool's Script handler pinned at the top of its Timing (call → Before the AI, output → During AI Output, after → After the AI), with no grip. **Owners** gains Items, Effects and Tools groups. Selecting any of these rows edits its code in place in the detail pane, with a footer that opens its owner (Q12 for Tools). No new drags: ordering lands in tickets 03 and 04.

This ticket owns the Script write path for item and Effect homes, which tickets 03, 04 and 05 use.

## Acceptance criteria

- [x] Items lists item Timings, then items, then their Scripts; empty Timings show their count of 0. (bench "lists item timings, then items, then their scripts")
- [x] Each Turn lists every Effect's Each Turn scripts in today's run order. (bench "lists every Effect’s Each Turn script in run order": Effects-tab order, T02-1)
- [x] A World Tool with a Script handler shows pinned at the top of its Timing in Turn, with a pin icon and no grip, and under Tools in Owners. (bench "pins a World Tool’s script"; live read on Emberwatch: offer_prayer, no grip)
- [x] Selecting an item, Effect or Tool row edits its code in place; each edit is one undo Step and Reveal Origin finds it. (bench "edits a script selected in %s in place, as one undo step"; "returns to the Scripts tab with an item / Effect / Tool script’s row and box")
- [x] Each footer opens the item, Effect or Tool in its own tab with the Script revealed. (bench "opens the owner of a script selected in %s", "opens a Tool’s script on the Tools tab")
- [x] Search finds Scripts of every home; Collapse All covers the new groups. (bench "finds every home’s scripts by search", "collapses the Items view’s groups")
- [x] An outside selection (Find All Uses, a footer, Insert) of an item or Effect Script opens Items or Each Turn, where ticket 01 falls back to Turn; Find All Uses and Insert are tested in each view. (per T02-3, Find All Uses and footers of item and Effect Scripts open their owner's tab; a search pick opens Items or Each Turn; bench "follows a Find All Uses row … from %s" and "lands a Formaquestion Insert … from %s" in all four views)
- [x] The T01-4 hints show only for a world with no item or Effect Scripts. (bench "switches between Turn, Each Turn, Items and Owners" shows them; the Items and Each Turn tests show none)
- [x] Item and Effect rows have no grip in this ticket (reworded by T02-8); Tool rows have no grip. (bench row reads: no grip in Items, Each Turn, Owners; Tool row has an empty slot; a Tool row drag changes nothing)
- [x] Tests through the World Editor bench cover each line above, and a guard is proved to bite. (dropping the Tool-row top rule, the item write case, and the per-home Timing list each turned tests red)
- [x] ScriptsGuide and World-Editor-Items, World-Editor-Effects and the Tools doc mention the Scripts tab where they name script editing.
- [x] Frames: `.scratch/frames/scripts-tab-items-dark-1280.png`, `.scratch/frames/scripts-tab-each-turn-light-1280.png`. (Emberwatch; the Each Turn frame adds two sample Effect scripts, since Emberwatch has none)
- [x] Changelog fragment written.

For you: editing an item's When Used script from the Scripts tab on Emberwatch.

## Landed

**Not verified**
- Criterion 27 was reworded by T02-8 to "Item and Effect rows have no grip in this ticket": no grip means no drag and no refusal notice. Tickets 03 and 04 add the grips.
- Insert while Owners shows keeps Owners, because Owners lists world scripts ("Owners keeps any key", T02-3). Each Turn and Items hand an Insert to Turn.
- No path lands a Find All Uses or a footer selection of an item or Effect Script on the Scripts tab (T02-3 sends them to the owner's tab), so only search and Reveal Origin exercise that fallback.

**For you**
- Editing an item's When Used script from the Scripts tab on Emberwatch. Frame: `.scratch/full-scripts-tab-02/frames/scripts-tab-items-dark-1280.png`.
- The Each Turn view on a world with Effect scripts. Frame: `.scratch/full-scripts-tab-02/frames/scripts-tab-each-turn-light-1280.png`.
- Emberwatch's offer_prayer Tool pinned at the top of Before the AI in Turn, and its in-place code box.
