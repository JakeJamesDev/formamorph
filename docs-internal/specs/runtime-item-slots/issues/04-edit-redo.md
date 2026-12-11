# 04: Edit Redo

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Opus at medium, the default: a clear-scope UI state feature on top of 03's edit kind, checked by the GamePanels harness.

## What to build

After the player undoes an edit, the item's popup offers Redo, so an edit is never lost before the turn commits (spec Q17, Q18, Q19, and Modules "Redo state").

- Redo state is UI-session state per runtime item: the target values of the undone edit. It is never saved.
- Redo puts the edit and its tray entry back.
- Redo clears on a new edit to that item, the turn commit, load, regenerate, rewind, new game and persona switch.
- Redo of an edit that changed the slot is refused while an instance is equipped, with 03's tip.
- Redo follows the panel's disabled gate.
- The tray's undo model doesn't change.

## Acceptance criteria

- [x] Tests: Undo then Redo restores the edit and the entry; a new edit clears Redo; the turn commit, a load and a regenerate clear it; Redo of a slot change is refused while equipped. Verified: `GameViewer.itemRedo.test.tsx`, `GamePanels.itemEdit.test.tsx`, `edit.test.ts`.
- [x] Each clear trigger is mutation-tested: remove it and a named test fails. Verified: turn commit, load, regenerate with rewind, Regenerate Stats, persona switch and new edit each turned a named test red. A new game has no clear to remove, since its Gameplay provider mounts empty.
- [x] Changelog fragment. Verified: `docs-internal/changelog.d/runtime-item-slots-04.md`.

## Landed

**Not verified**
- Undo and Redo in live play with a real runtime item. The popup was checked in the Design System showcase, and the tray in `GameViewer.itemRedo.test.tsx`.

**For you**
- Edit a runtime item in play, undo it in the tray, then press Redo in its popup. Check that it reads well.
- Edit and Redo now sit in a row at the bottom of the popup, not under the description as 03 had Edit. Repeated Redo clicks change the description's height, so the old place moved the buttons.
- Frames: `.scratch/runtime-item-slots-04/frames/item-redo-desktop-dark.jpg` and `.scratch/runtime-item-slots-04/frames/item-redo-locked-mobile-light.jpg`.
- If you stop Regenerate Stats, Redo comes back with the rest of the turn.
- The changelog entry opens an Inventory topic, while 03's related entry has none.
- Review note not taken: Redo clears at five separate places, one per trigger.
