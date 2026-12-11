# 01: Runtime Item Slot Rules

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Opus at high: it changes the save shape (a runtime item's Slot Rule) and retypes the inventory call across seven rule readers.

## What to build

The base the other tickets build on (spec: Modules "Runtime item type", "Slot rule resolver", "AI inventory block", "Save load"). No AI or UI path sets a slot yet. A runtime item that carries a Slot Rule behaves exactly like an authored item with the same rule.

- A runtime item gets an optional Slot Rule. v1 shape: Either of, with exactly one slot.
- One resolver gives the Slot Rule of an authored or runtime item. Every rule reader uses it: the equip op, the pass's slot-name match, the Inventory tab's Equip button, the Body misfit check, the script sandbox snapshot, item icons and the AI slot mark.
- The inventory call's runtime item list becomes required. The panel's call passes it.
- The AI's equipped line uses a runtime item's description when it has one.
- Save load keeps a runtime Slot Rule only in the valid Either of shape with a list of slot ids. It drops a malformed rule and does not throw.
- A `saveTypeDecisions` entry (additive) and an updated save-type snapshot.

## Acceptance criteria

- [x] A runtime item with a Slot Rule equips from the panel and from the pass. A holder whose Body lacks the slot can't equip it. (`slotRule.test` "a runtime item", `pass.test`, `InventoryTab.equipped.test`, `GamePanels.inventory.test`.)
- [x] A Body change unequips a runtime item that its rule no longer allows. (`settle.bodies.test`: the log names the item.)
- [x] The AI inventory block shows the slot mark for a slotted runtime item and none for a slot-less one. An equipped runtime item shows its description. (`inventoryContext.slots.test`.)
- [x] A runtime Slot Rule survives a save round trip. A malformed one loads as slot-less. (`saveCodec.test` round trip with four malformed shapes; `items.test` for dedupe and dropped ids.)
- [x] Each rule reader's switch to the resolver is mutation-tested: put the authored-only lookup back and a named test fails. (12 of 14 mutations fail a named test; the two script-landing settles and the sandbox snapshot are under Not verified.)
- [x] Changelog fragment. (`docs-internal/changelog.d/runtime-item-slots-01.md`.)

## Landed

**Not verified**
- The sandbox snapshot reads the resolver, but no runtime instance reaches the sandbox today (ruling 1).
- The script-landing settles pass the live runtime list. Restoring `[]` fails nothing: for an Either of rule, `bodyMisfits` gives the same result, and the chain drops the settle's Body log.
- `occupiedSlots` in the equip op and the snapshot now reads the resolver too. Same result for Either of; it matters once a runtime item can be All of.

**For you**
- Extras: Entity Equipped names a runtime item (ticket 03's row half is done), and the settle log names a runtime item instead of "An item".
- Save load drops the non-string ids from a mixed slot list and keeps the rest (ruling 4 read as "keep the string list").
- Follow-ups: the Formaquestion `playerViewWorld` and `traitGates` item rows stay authored-only (ruling 2).
- Review notes not taken: `items` and `runtimeItems` travel as a pair through five state shapes; `InventorySettleState.runtimeItems` and `SandboxState.runtimeItems` stay optional.
