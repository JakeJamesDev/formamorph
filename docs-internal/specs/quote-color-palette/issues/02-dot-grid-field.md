# 02: Dot Grid Field

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: One shared component from a prototype, built on 01's key list and hue order, with tests at an existing seam.

**What to build:** replace the entity Quote Color Select with the dot grid popover from prototype variant B (spec Q6, Q8, Q12). The trigger shows the dot and the picked name in its color. The popover holds Auto, then 4 rows of 8 dots in 01's hue order, then a sample quote line that follows hover, focus and the current pick. One `grid` with roving focus, where arrow keys move by row and column. Each dot is a named `gridcell` button. A pick closes the popover. Add the grid to the Design System showcase, and update the doc's Speaker Quote Colors entry and its pattern list.

- [x] The field test keeps "shows Auto", "shows the pinned swatch by name" and the Advanced-only case, with the new roles. (`EntityFields.quoteColor.test.tsx`, 9 pass)
- [x] The field test: picking a dot stores the key, Auto clears it, arrow keys move by row and column, the sample takes the hovered dot's color and then the focused dot's, and each dot has its name. (same file; a broken column move and a dropped focus preview each failed their test)
- [x] The sample text follows the Writing Guide, and copy-sweep passes on the field. (`copy:sweep` reported nothing on the picker or its string)
- [x] The showcase has the dot grid, and the Design System doc describes 32 swatches, the auto palette (spec Q18), and the dot-grid pattern. (DOM read: 32 dots in 4 rows at `tab=dot-grid`; 32/21 text came with ticket 01)
- [x] Frames show the field in light and dark mode, with the popover open. (Playwright, 1280 and 375 wide)
- [x] The changelog fragment states the new picker for authors. (`changelog.d/quote-color-palette-02.md`)

For you: open an entity's Profile tab in Advanced mode and pick a few colors in the grid, with the mouse and with the arrow keys.

## Landed

Two review agents (Standards and Spec) read the diff. Frames: `.scratch/quote-color-palette-02/frames/`.

**Not verified**

- Nothing. Every criterion is ticked. Touch was not tried on a real device; 375 wide was a desktop browser viewport.

**For you**

- Open an entity's Profile tab in Advanced mode and pick a few colors in the grid, with the mouse and with the arrow keys.
- With Auto hovered or picked, the sample line shows the word **Auto**, as in prototype B. Judge whether that is enough.
- Judge the picked mark (ring on the dot) against the focus mark (ring on the cell): `.scratch/quote-color-palette-02/frames/quote-color-dark-1280.png`.
