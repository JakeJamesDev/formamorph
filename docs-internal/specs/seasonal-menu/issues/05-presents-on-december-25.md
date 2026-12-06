# 05: Presents On December 25

Status: ready-for-agent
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

- [ ] A render test: with the date forced to December 25 the presents are in the document; on December 24 and December 26 they are absent.
- [ ] A test: each box's base lies below the drift surface at its own position, at 55% and at 100% settled.
- [ ] The presents paint under the drift: a DOM read of the layer order.
- [ ] Frames at 1440×900 with the date forced to December 25: `.scratch/frames/presents-dark.png` and `.scratch/frames/presents-light.png`, and one crop of the tree's foot at `.scratch/frames/presents-foot.png`. No box shows a gap between its foot and the snow.
- [ ] One frame at the mobile preset: `.scratch/frames/presents-mobile.png`. No present covers a control.
- [ ] The Design System entry covers the presents. The changelog fragment covers them, folded into the unreleased Seasonal Menu entry.

For you: force the date to December 25 and look at the foot of the tree. Say if the presents look seated in the snow.
