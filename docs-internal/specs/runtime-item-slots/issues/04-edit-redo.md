# 04: Edit Redo

Status: ready-for-agent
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

- [ ] Tests: Undo then Redo restores the edit and the entry; a new edit clears Redo; the turn commit, a load and a regenerate clear it; Redo of a slot change is refused while equipped.
- [ ] Each clear trigger is mutation-tested: remove it and a named test fails.
- [ ] Changelog fragment.
