# 12: Trait and Effect Rows on Traits

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Model, Authoring UI, Ticket 04 rulings)

Model rationale: new engine paths in the trait switch for traits that hold other traits and Effect Copies, with cycle and reversal cases.

## What to build

A trait's row list gains trait rows and Apply Effect rows, beside ticket 04's stat rows. A trait row grants another trait while the trait holds. An Apply Effect row holds an Effect Copy while the trait holds; the copy ignores duration and ends with the trait, as an Equipped item's Apply Effect row does. Both reverse exactly when the trait goes off.

## Acceptance criteria

- [x] The trait editor offers Add Trait and Add Effect beside Add Stat, through the shared row editor. `ModifierRowsEditor.traitRows.test.tsx`; DOM read on Emberwatch's Human trait in the preview (label "Changes", trait row, Effect row with Power, no Duration).
- [x] A trait row grants its trait while the source trait holds and removes it when the source goes off, unless another source still grants it. `settle.traitRows.test.ts` "grants its trait…" and "keeps a trait another source still grants".
- [x] An Apply Effect row holds an Effect Copy while the source trait holds; the copy ends with the trait. "holds the Effect Copy on the entity at its power…", "ends in the same settle as a gate…", "survives the load…".
- [x] A trait that grants itself, directly or through a chain, does not loop. Tested. "settles a trait that grants itself", "holds a ring only while a root reaches it", "ends with its trait when the Effect grants that trait back"; the ring guard was mutated and those three went red.
- [x] Works for the player, an entity and `target: 'global'` where it applies. Settle tests for an entity's trait, a world trait (played entity's tree, played persona's stats) and the played entity's own trait. Per the Ticket 12 ruling the new rows carry no `target: 'global'`.
- [x] A Link can override the new rows. "grants and holds what the override names, not what the original does".
- [x] The traits user doc describes the new rows. `docs/World-Editor-Traits.md` "Trait and Effect Rows"; help topic `worldEditor.statChanges`.
- [x] Changelog fragment written. `docs-internal/changelog.d/modifiers-12.md`.
- [x] Response carries the export-shape reminder.

For you: a trait that grants another trait and one that holds an Effect, toggled on and off in play.

## Landed

**Not verified**
- None.

**For you**
- For you: a trait that grants another trait and one that holds an Effect, toggled on and off in play.
- The trait panel's list label is now **Changes** (was **Stat Changes**), agreed with ticket 05, and its help button reads **About Changes**.
- Deleting an Effect now also removes Apply Effect rows naming it from world traits and entities' own traits, as it already did from items.
