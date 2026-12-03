# 03: Locked Text Waits For A Lock

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

Locked Text is disabled until something can lock the location, and its paragraph moves behind an ⓘ.

- Disabled while neither the location nor any location above it has an Unlocked requirement and the text is blank; whitespace counts as blank (Q1). Use ticket 01's lookup.
- The state never flips to disabled while the field has focus; it settles on blur.
- The shared text field gains muted read-only styling, `aria-readonly` and a description of why, without the notice that shifts the layout. Other read-only uses of that field keep their look unless the spec session agrees.

## Acceptance criteria

- [ ] Disabled with no rows and no text; editable with a row, with text and no rows, and with no rows inside a location that has one (component tests).
- [ ] Clearing the box and typing again works; the field disables only after blur.
- [ ] Undo and redo of the text and of the first or last row leave the right state.
- [ ] The label row, its buttons and everything below keep their positions across the states (DOM read).
- [ ] The disabled field exposes `aria-readonly` and a description.
- [ ] Removing the last row never clears the text.
- [ ] The ⓘ copy matches what the in-play lock line does, including an inner location with no text.
- [ ] Frames `.scratch/frames/locked-text-off.png` and `locked-text-on.png`, both themes.
- [ ] A changelog fragment covers the author-visible change.
- [ ] World and save `.json` shape unchanged.

For you: on a location's Presence tab, judge whether the disabled Locked Text reads as waiting for a lock.
