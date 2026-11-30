# 03: Item Rows as Modifiers

Status: ready-for-human
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Model, Authoring UI, Migration)

Model rationale: migrates shipped world and save shapes and rebuilds an editor section; owns the shared row editor ticket 04 reuses.

## What to build

An item's Stat Effects, Trait Effects and After Use Effects become one list of rows grouped under Equipped, Owned, First Obtain and After Use. Each row is a stat change, a trait or an Apply Effect (Body arrives in ticket 05). First Obtain and After Use rows can be Instant or timed; a timed plain row applied again runs as a separate copy. Items settle through the Modifier settle. Shipped worlds migrate their item rows, and shipped saves convert the item ledger, with no change in behavior.

## Acceptance criteria

- [x] The item editor shows one list grouped by When; each group adds stat, trait or Apply Effect rows. The row editor is a shared component ticket 04 reuses. `ItemModifiersField.test.tsx`; `ModifierRowsEditor` (generic over `ModifierRow`, `once` and `adopt` props); DOM read in the preview, frame `.scratch/modifiers-03/frames/item-rows-editor.jpg`.
- [x] `migrateWorld` turns item stat rows, trait rows and After Use Effect rows into Modifier rows; twice gives the same result. `effectMigration.test.ts` "points each item at its Effects…" and "gives the same world when it runs again"; `bundledEffects.test.ts` "migration changes nothing".
- [x] A shipped save's item ledger converts into the Modifier ledger; a turn later every stat is where it would have been. `effectMigration.test.ts` "convertTimedRows for While Owned and While Equipped records" and the existing timed-row cases; mutation-tested.
- [x] Equipped and Owned rows hold while their source holds and reverse exactly on unequip or loss. `inventory/effects.test.ts` (clamped gain, cap carry Q110, lost item gone from the world); mutation-tested.
- [x] First Obtain and After Use stat rows are Instant by default; an Instant bound change writes into the stat's base. `inventory/effects.test.ts` "acts on an After Use row once and for good…", "applies On First Obtain once per owner…".
- [x] A timed plain row stacks on reapplication with no cap and reverses each copy alone. `inventory/effects.test.ts` "stacks a timed After Use row with no cap…"; timed trait row in `settle.heldRows.test.ts`.
- [x] The emberwatch bundled world plays the same before and after (stats after a fixed sequence of item uses and turns match). `emberwatchItemPlay.test.ts`: gains, uses, a loss and 8 hours of turns; the expected numbers are derived from the item rules, not measured on the old engine.
- [x] `docs/World-Editor-Items.md` describes the new list. Also `World-Editor-Effects.md` and `WorldFormat.md`.
- [x] Changelog fragment written. `docs-internal/changelog.d/modifiers-03.md`.
- [x] Response carries the export-shape reminder.

## Landed

**Not verified**
- None. The emberwatch "before" numbers come from the item rules, since the old engine is gone from this tree.

**For you**
- The **Effects** tab of an item in the World Editor: four groups, each with **Add Stat**, **Add Trait** and **Add Effect**, and the group hints. Frame: `.scratch/modifiers-03/frames/item-rows-editor.jpg`.
- An Effect row under **While Equipped** (a ring that keeps Regeneration on): its Effect shows in the Inventory tab's Effects list with no time left, as a Permanent one does, and scripts can read it but not remove it. Tickets 08 and 09 own that display.
- ⚠️ Export shape: worlds change (`item.modifiers` replaces `statEffects`, `traitEffects` and `effectApplies`), and saves change (held and timed item rows are Modifier copies with `held` and `row` origins, `itemDelta` folds into `modifierDelta`, the item ledger keeps first-obtain bookkeeping only). Still format 15; shipped worlds and saves convert on load.
- The server's world-format detector port shares `src/lib/__fixtures__/world-formats.json`, which gains the "Item Modifier Rows" signal.
