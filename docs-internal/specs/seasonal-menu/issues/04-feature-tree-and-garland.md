# 04: Feature Tree And Garland

Status: ready-for-agent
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

- [ ] A render test: the feature tree, its star and the garland are in the document on a December date.
- [ ] A render test with the motion flag off: no bulb has a running animation.
- [ ] The garland is in the front layer and takes no pointer events: a click on a top bar button under a bulb reaches the button. A DOM read and one real click in the preview.
- [ ] Frames at 1440×900 with the date forced to December 18: `.scratch/frames/lights-dark.png` and `.scratch/frames/lights-light.png` in the default theme, and `.scratch/frames/lights-forest-dark.png`. The star is fully visible below the tiles.
- [ ] In light mode the warm white bulbs are visible against the page: read the computed colors and report the contrast.
- [ ] One frame at the mobile preset: `.scratch/frames/lights-mobile.png`. The garland does not hide a label.
- [ ] The Design System entry covers the feature tree, the garland and the bulb colors. The changelog fragment covers the lights, folded into the unreleased Seasonal Menu entry.

For you: watch the lights twinkle on the tree and on the garland. Judge the speed, and whether the garland gets in the way of the top bar.
