# 03: Item Event Order

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Model rationale: a small runner change with a shipped-behavior guard, plus one drag rule in the tab.

## What to build

An author drags an item's Script above another of the same item in the same item Timing, and the runner runs that item's Scripts at that event in the new order. A drag onto another item's Script, or into another Timing, is refused with a short notice that says the Script stays with its item. Items with no `order` run in stored order, as today.

## Acceptance criteria

- [x] In Items, a drag inside one item and Timing writes `order` for that item's Scripts at that Timing, as one undo Step. Bench: "reorders inside one item and timing…" and "moves a script dropped on its own item's row to the top…".
- [x] A drag onto another item or another Timing is refused with the drop refusal notice, worded for the item. Bench: "refuses a drop onto another item…" ("stays with <item>") and "refuses a drop into another timing…" (Timing wording, T03-1).
- [x] The item Script runner runs one item's Scripts at one event in `order`; with no `order`, in stored order. `statCodeTurn.itemScripts.test.ts` "item event order", with and without the turn's row order.
- [x] A world without `order` on item Scripts runs exactly as before (test on a bundled world with item Scripts). Emberwatch ships no `order` on item scripts (new test), and its crown and flask runner tests pass through the sort.
- [x] Runner and bench tests cover each line above, and the order guard is proved to bite by reverting the sort. Reverting the sort turned the two row-order runner tests red; dropping the same-item check turned the cross-item bench test red.
- [x] Scripts-Reference's run-order row and ScriptsGuide mention item event order. New "Item script order" row; ScriptsGuide step 8.
- [x] Changelog fragment written.

Export shape: item Scripts start to carry `order` after a drag. Additive; remind the user in the landing.

## Landed

**Not verified**

- Nothing left unticked. A real pointer drag in the Items view was not driven: jsdom has no layout, so the bench calls the tree's drop. The preview showed grips on item script rows and none on group rows: `.scratch/full-scripts-tab-03/frames/items-view-grips-dark-800.jpg`.

**For you**

- An item with two When Used scripts that write the same stat, reordered by drag in Scripts › Items, then used in a short play: the later script's write wins.
