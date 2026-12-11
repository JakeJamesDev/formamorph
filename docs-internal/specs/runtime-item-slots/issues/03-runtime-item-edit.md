# 03: Runtime Item Edit

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Opus at high: it adds an Action List kind to the save shape and changes the undo snapshots.

## What to build

The player can fix a runtime item from its popup (spec Q4–Q11, Q16, C3, C4, and Modules "Item popup" and "Action List").

- A runtime item's popup gets an edit pencil wherever it opens: carried, equipped, on the ground, and on another owner. Authored items get no pencil.
- The form edits the description and the slot. The slot picker has a None choice. There is no name field.
- The slot field is locked while any instance is equipped. The tip names who wears it.
- An edit changes the whole item, so every instance shows it.
- The pencil follows the panel's disabled gate: it is disabled, not hidden, while a turn runs or a past page shows.
- The equipped popup on another owner (`EntityEquipped`) shows a runtime item's real name and description. Its edits reach the same Action List channel as the Inventory tab's popup.
- A new never-told Action List kind, edit. Its snapshot is the state before the entry. It collapses only into the newest entry when that entry is an edit of the same item. An edit back to the original values removes its entry.
- A `saveTypeDecisions` entry (additive) and an updated save-type snapshot.
- The describer never overwrites an edited description. A description cleared to empty can be filled again.

## Acceptance criteria

- [x] GamePanels harness tests: the pencil shows only for runtime items, and has no name field; description and slot edits change every instance; the lock and its tip show while equipped; the pencil is disabled while a turn runs. (`GamePanels.itemEdit.test.tsx`, 18 tests; each guard fails with its bug put back.)
- [x] The popup on another owner shows a runtime item's name, description and pencil. (`GamePanels.itemEdit.test.tsx`, and `GameViewer.itemEdit.test.tsx` for the entity popup and the tray.)
- [x] Action List tests: the edit kind is never told. Edit X, equip Y, edit X gives two entries, and Undo of the second keeps the first edit. A no-op edit leaves no entry. The entry survives a save round trip. (`actionList.test.ts`, `saveCodec.test.ts`.)
- [x] Changelog fragment. The copy follows the Writing Guide. (Read against it; `docs/How-to-Play.md` also covers the edit.)

For you: open a runtime item's popup in play, edit it, undo it in the tray, and check that it reads well.

## Landed

**Not verified**
- The edit in live play with a real runtime item. The `items` dev fixture has none, so the popup was checked in the Design System showcase and the tray in `GameViewer.itemEdit.test.tsx`.

**For you**
- open a runtime item's popup in play, edit it, undo it in the tray, and check that it reads well.
- Frames: `.scratch/runtime-item-slots-03/frames/item-edit-desktop-dark.jpg` and `.scratch/runtime-item-slots-03/frames/item-edit-mobile-light.jpg`.
- Known loss, not fixed here (ruling 4): Regenerate Stats drops the panel actions made after the turn, so it also drops an item edit. Every panel action already behaves this way.
- If a turn equips the item while the form is open with a new slot picked, Save keeps the description and drops the slot. The slot field shows the lock tip.
- Review notes not taken: the showcase builds its own sample lock text, since it has no GameplayContext; the runtime item lookup stays a one-line `find` in three places.
