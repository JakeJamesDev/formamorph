# 03: Locked Text Waits For A Lock

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

Locked Text is disabled until something can lock the location, and its paragraph moves behind an ⓘ.

- Disabled while neither the location nor any location above it has an Unlocked requirement and the text is blank; whitespace counts as blank (Q1). Use ticket 01's lookup.
- The state never flips to disabled while the field has focus; it settles on blur.
- The shared text field gains muted read-only styling, `aria-readonly` and a description of why, without the notice that shifts the layout. Other read-only uses of that field keep their look unless the spec session agrees.

## Acceptance criteria

- [x] Disabled with no rows and no text; editable with a row, with text and no rows, and with no rows inside a location that has one (component tests). LocationManager.lockGate.test.tsx, "Locked Text waits for a lock".
- [x] Clearing the box and typing again works; the field disables only after blur. test "keeps taking input after the box is cleared", and the same steps in the browser.
- [x] Undo and redo of the text and of the first or last row leave the right state. the two "settles on … undo and redo" tests.
- [x] The label row, its buttons and everything below keep their positions across the states (DOM read). bounding boxes identical in both states at 1440x900.
- [x] The disabled field exposes `aria-readonly` and a description. test helper `isOff`.
- [x] Removing the last row never clears the text. test "keeps the text when the last row goes".
- [x] The ⓘ copy matches what the in-play lock line does, including an inner location with no text. read against `lockLine`; wording from the spec session.
- [x] Frames `.scratch/frames/locked-text-off.png` and `locked-text-on.png`, both themes. stored as `locked-text-off-dark.png`, `-off-light.png`, `-on-dark.png`, `-on-light.png`.
- [x] A changelog fragment covers the author-visible change. 03-locked-text-waits-for-a-lock.md.
- [x] World and save `.json` shape unchanged. no type or stored field changed.

For you: on a location's Presence tab, judge whether the disabled Locked Text reads as waiting for a lock.

## Landed

**Not verified**

- No unticked criterion. Outside the criteria: the mobile tap on a disabled box, and removing the last chip through Chip Options, were read in code only.

**For you**

- On a location's Presence tab, judge whether the disabled Locked Text reads as waiting for a lock. Frames: `.scratch/editor-field-help-03/frames/locked-text-off-dark.png`, `locked-text-off-light.png`.
