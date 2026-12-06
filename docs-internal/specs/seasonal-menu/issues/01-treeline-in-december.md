# 01: Treeline In December

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: the ticket has a `For you:` line (the look across themes), and it sets the shared shapes that tickets 02 to 05 build on.

## What to build

In December the main menu shows the fir treeline and its glow, in the colors of the player's theme (Q1, Q2, Q9, Q12, Q13, Q14). Outside December the menu is unchanged.

This ticket is the tracer bullet. It builds the path from a date to a scene on screen, and it owns every shape the later tickets share:

- **Season schedule:** the pure function from a date to the active season and its day values. For Christmas it returns the snow depth (`min(day, 25) / 25`) and the presents flag (day 25), although nothing draws them yet.
- **Overlay host:** mounted beside the main menu. It owns the back layer (behind the menu's controls) and the front layer (in front of the menu, behind dialogs). It reads the date at mount and when the window becomes visible again. It passes depth, the presents flag, and a motion flag to the scene. The motion flag is false with reduced motion.
- **Color tokens:** the snow, flake and shade colors and the glow strength from the spec's Colors block, for light and dark mode.
- **Christmas scene, part one:** two rows of fir silhouettes along the bottom edge, taller toward the screen edges, in front of the glow.
- **Dev router:** a parameter on the main menu view that overrides the schedule's date.
- **Docs:** a Design System entry for the seasonal overlay, its layers and its color derivation, and a changelog fragment.

The prototype on `prototype/seasonal-menu` shows the look. Rewrite it; do not copy it.

## Acceptance criteria

- [ ] The schedule's unit tests cover November 30 (no season), December 1 (depth 1/25), December 18 (18/25), December 25 (full depth, presents), December 26 (full depth, no presents), December 31 (active), and January 1 (no season).
- [ ] A main menu render test shows the overlay in the document on a December date and absent on a date outside December.
- [ ] The same test reads both layers as `pointer-events: none`.
- [ ] The same test reads the rectangle of one menu control with the overlay on and off, and the two are equal.
- [ ] The dev-router date parameter shows the treeline on any real date, and it has an entry in the dev routes list.
- [ ] The overlay is absent in the Game Viewer and the World Editor: a DOM read on each view.
- [ ] No scene color is a fixed value: each one resolves from the theme tokens. Read from the computed styles in two color themes.
- [ ] Frames at 1440×900 with the date forced to December 18: `.scratch/frames/treeline-dark.png` and `.scratch/frames/treeline-light.png` in the default theme, and `.scratch/frames/treeline-forest-dark.png`.
- [ ] One frame at the mobile preset: `.scratch/frames/treeline-mobile.png`. The treeline does not cover a control.
- [ ] The Design System has the seasonal overlay entry, and the changelog fragment exists.

For you: look at the treeline in your own theme and in one light theme. The trees must read as shadows, and the glow must not tint the tiles.
