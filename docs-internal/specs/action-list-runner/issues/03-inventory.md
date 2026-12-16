# 03: Inventory Ops Enter the Runner

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk: the apply moves whole into one handler, and the inventory mounted tests check the result.

**What to build:** every inventory op from the panel enters through the **Action List Runner**. A use of an item with no Uses now joins the list and can be undone (Q6). The inventory panel keeps planning the facts and sends them to the Runner.

The op is applied inside the view's inventory handler, so the first land and the re-land share one apply, one world and one presence set. Compare the panel's presence set with the re-land's first, and use the one the player sees in the panel. "Unlanded" means the op was skipped, decided before any run (Q6). A panel write that never lists (a gain, several ops at once, losing a carried item) goes through the unlisted run: guarded, busy, no entry.

- [x] The inventory panel's reverse/snapshot/add trio is gone; the panel calls the Runner. (`InventoryPanelSettle` holds `act` and `runUnlisted`.)
- [x] Using an item with no Uses from the panel lists one entry, and undo puts back what its scripts and After Use effects wrote. (Mounted test in `GameViewer.actionList.test.tsx` checks a script write. After Use effects use the same undo snapshot and have no case of their own.)
- [x] Repeats of one op collapse into one entry with a count, as today. (`actionListHandlers.test.ts`.)
- [x] An unlisted panel write is refused while busy, counts as busy, and adds no entry. (Generic case in `actionListRunner.test.ts`; no inventory-specific mounted case.)
- [x] The inventory hook's list tests keep their planning cases; their protocol cases move to the Runner's tests (Q7).
- [x] A changelog fragment records the listed item use.

## Landed

One inventory handler applies the panel's op for a first land and a re-land (Q17, Q18). `panelOpOf` and `ranFacts` moved to `src/lib/inventory/panelOp.ts`.

The old assertion that the settle rebuilds after the scene names a character is gone. The settle no longer holds scene values. The test now checks that a give is unlanded before the naming and lands after it.

**Not verified**

- No check in a browser. No rendered UI changed.

**For you**

- In Game: use an item that never runs out, then undo it in Since Last Turn.
