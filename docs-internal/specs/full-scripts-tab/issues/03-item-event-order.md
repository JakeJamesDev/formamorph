# 03: Item Event Order

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Model rationale: a small runner change with a shipped-behavior guard, plus one drag rule in the tab.

## What to build

An author drags an item's Script above another of the same item in the same item Timing, and the runner runs that item's Scripts at that event in the new order. A drag onto another item's Script, or into another Timing, is refused with a short notice that says the Script stays with its item. Items with no `order` run in stored order, as today.

## Acceptance criteria

- [ ] In Items, a drag inside one item and Timing writes `order` for that item's Scripts at that Timing, as one undo Step.
- [ ] A drag onto another item or another Timing is refused with the drop refusal notice, worded for the item.
- [ ] The item Script runner runs one item's Scripts at one event in `order`; with no `order`, in stored order.
- [ ] A world without `order` on item Scripts runs exactly as before (test on a bundled world with item Scripts).
- [ ] Runner and bench tests cover each line above, and the order guard is proved to bite by reverting the sort.
- [ ] Scripts-Reference's run-order row and ScriptsGuide mention item event order.
- [ ] Changelog fragment written.

Export shape: item Scripts start to carry `order` after a drag. Additive; remind the user in the landing.
