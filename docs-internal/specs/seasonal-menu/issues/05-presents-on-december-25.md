# 05: Presents On December 25

Status: ready-for-human
Blocked by: 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: the ticket has a `For you:` line (whether the presents look seated in the snow), which no gate checks.

## What to build

On December 25, three presents stand in the snow at the foot of the feature tree (Q8).

- The presents show when the schedule's presents flag is set. On every other day they are absent.
- One present stands left of the trunk and two stand right of it. Each has its own size.
- Each box stands a few pixels below the drift surface at its own position, read from ticket 03's drift shape. The drift paints over its foot, so the presents sit in the back layer under the drift.
- The boxes follow the drift while it settles.
- Box colors come from the theme's primary color. Ribbons use the warm white.
- The feature tree's position comes from ticket 04.

## Acceptance criteria

- [x] A render test: with the date forced to December 25 the presents are in the document; on December 24 and December 26 they are absent. `MainMenu.presents.test.tsx`.
- [x] A test: each box's base lies below the drift surface at its own position, at 55% and at 100% settled. `presentSeats.test.ts`, at both box edges on three window sizes; proved red with a center-sampled seat.
- [x] The presents paint under the drift: a DOM read of the layer order. Live preview, back layer: glow, treeline, feature tree, presents, drifts; also the render test, proved red with presents after drifts.
- [x] Frames at 1440×900 with the date forced to December 25: `.scratch/frames/presents-dark.png` and `.scratch/frames/presents-light.png`, and one crop of the tree's foot at `.scratch/frames/presents-foot.png`. No box shows a gap between its foot and the snow. Playwright, still scene; `presents-foot-settling.png` shows 55% with motion.
- [x] One frame at the mobile preset: `.scratch/frames/presents-mobile.png`. No present covers a control. The presents are in the back layer, so the account button and footer paint over them.
- [x] The Design System entry covers the presents. The changelog fragment covers them, folded into the unreleased Seasonal Menu entry. Topic "Christmas Main Menu".

For you: force the date to December 25 and look at the foot of the tree. Say if the presents look seated in the snow.

## Landed

**Not verified**

- None. The light frames predate `28b1a5f80` (Remove The Snow Edge), so they still show the drift's light-mode edge.

**For you**

- Force the date to December 25 and look at the foot of the tree. Say if the presents look seated in the snow. Frames: `.scratch/seasonal-menu-05/frames/presents-foot.png`, `presents-foot-light.png`, `presents-foot-settling.png`.
- On a phone the account button and the footer cover most of the presents (`.scratch/seasonal-menu-05/frames/presents-mobile.png`). Say if that is fine.
