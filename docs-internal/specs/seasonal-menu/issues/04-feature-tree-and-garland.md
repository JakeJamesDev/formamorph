# 04: Feature Tree And Garland

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: the ticket has a `For you:` line (how the lights look and twinkle), which no gate checks.

## What to build

The lights of the Christmas scene (Q6, Q7, Q11).

- **Feature tree:** one fir in the bottom-left corner, in the back layer, darker than the treeline. A string of lights winds down it from side to side, and a star sits on top. At a 1440×900 window its top stays below the first rows of world tiles.
- **Garland:** a string of lights on the top edge of the screen, in the front layer, with a shallow droop.
- **Bulbs:** they alternate between the theme's primary color and a warm white. The star uses the warm white. Each bulb has a soft halo drawn as a second shape, with no filter.
- **Twinkle:** bulbs fade in and out on staggered delays. With the host's motion flag off, they hold still.
- **Position:** this ticket owns the feature tree's position as a shared value. Ticket 05 reads it to place the presents.

## Acceptance criteria

- [x] A render test: the feature tree, its star and the garland are in the document on a December date. `MainMenu.seasonalLights.test.tsx`: tree and star in the back layer, garland in the front layer, on December 18.
- [x] A render test with the motion flag off: no bulb has a running animation. `MainMenu.seasonalLights.test.tsx`, reduced motion: every bulb and the star have no `animationName`. A paired test checks they all twinkle with motion. Ignoring the flag turns the reduced-motion test red.
- [x] The garland is in the front layer and takes no pointer events: a click on a top bar button under a bulb reaches the button. A DOM read and one real click in the preview. Playwright at 1440×900: the garland and front layer compute `pointer-events: none`; `elementFromPoint` at a bulb over New World (bulb 780–785 × 5–9, button top 8) returns the button; a real mouse click there opened the World Editor.
- [x] Frames at 1440×900 with the date forced to December 18: `.scratch/frames/lights-dark.png` and `.scratch/frames/lights-light.png` in the default theme, and `.scratch/frames/lights-forest-dark.png`. The star is fully visible below the tiles. Star halo top 566 px, star tips 581–608 px; the second tile row ends at 550 px.
- [x] In light mode the warm white bulbs are visible against the page: read the computed colors and report the contrast. Bulb fill rgb(255, 217, 138) on page rgb(246, 247, 248): 1.3:1, user accepted, 2026-12-06 (option A of `.scratch/seasonal-menu-04/frames/lights-light-compare.png`, no ring).
- [x] One frame at the mobile preset: `.scratch/frames/lights-mobile.png`. The garland does not hide a label. At 375×812 the garland ends at 24 px with bulbs at y ≤ 14 px; the first control (Menu) starts at 16 px and holds no text there.
- [x] The Design System entry covers the feature tree, the garland and the bulb colors. The changelog fragment covers the lights, folded into the unreleased Seasonal Menu entry. Seasonal Overlay pattern: three Christmas sub-bullets, the `--season-warm` row, two mapping rows. Fragment `seasonal-menu-04.md` under Topic "Christmas Main Menu".

For you: watch the lights twinkle on the tree and on the garland. Judge the speed, and whether the garland gets in the way of the top bar.

## Landed

Layout: Settings button (1384, 8, 40×40) and first world tile (16, 154, 337.3×190) read the same on December 18 and November 30 at 1440×900.

**Not verified**

- The twinkle itself: the gates do not cover motion and no per-frame sampling ran. The frames hold the twinkle at full brightness.

**For you**

- Watch the lights twinkle on the tree and on the garland. Judge the speed, and whether the garland gets in the way of the top bar. Open `#dev?view=mainMenu&date=2026-12-18`.
- In light mode the tree is only a little darker than the treeline (shade alpha 0.25 against 0.2): see `.scratch/seasonal-menu-04/frames/lights-light.png`.
