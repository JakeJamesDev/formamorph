# 01: Treeline In December

Status: ready-for-human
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

- [x] The schedule's unit tests cover November 30 (no season), December 1 (depth 1/25), December 18 (18/25), December 25 (full depth, presents), December 26 (full depth, no presents), December 31 (active), and January 1 (no season). `seasonSchedule.test.ts`, plus a local-date parse test pinned to a zone west of UTC; it goes red with `new Date(value)`.
- [x] A main menu render test shows the overlay in the document on a December date and absent on a date outside December. `MainMenu.seasonal.test.tsx`, December 18 and November 30.
- [x] The same test reads both layers as `pointer-events: none`. Inline style, read through `getComputedStyle`; red with the rule removed.
- [x] The same test reads the rectangle of one menu control with the overlay on and off, and the two are equal. Changed with the spec session (jsdom rects are all zero): the test checks the Settings button keeps its place in the menu's tree, and the live rects at 1440×900 are equal. Settings `1384,8,40,40` and the first world tile `16,154,337.25,190` on both `date=2026-12-18` (2 layers) and `date=2026-11-30` (0 layers).
- [x] The dev-router date parameter shows the treeline on any real date, and it has an entry in the dev routes list. `#dev?view=mainMenu&date=2026-12-18` on December 6; comment entry in `devRoutes.ts`, `DevRoute.date`, `__fmDev.goto(…, { date })`.
- [x] The overlay is absent in the Game Viewer and the World Editor: a DOM read on each view. Both read 0 `[data-season-layer]` with `date=2026-12-18` (`modal=worldEditor`; `view=gameViewer&fixture=whiteRoom`).
- [x] No scene color is a fixed value: each one resolves from the theme tokens. Read from the computed styles in two color themes. Graphite primary `220 10% 92%` gives glow `rgba(233,234,237,0.16)` and fir fill `oklab(0.131 …)`; forest primary `158 40% 78%` gives glow `rgba(176,221,205,0.16)` and fill `oklab(0.121 -0.007 …)`. Light mode reads too.
- [x] Frames at 1440×900 with the date forced to December 18: `.scratch/frames/treeline-dark.png` and `.scratch/frames/treeline-light.png` in the default theme, and `.scratch/frames/treeline-forest-dark.png`. Plus `treeline-forest-light.png`.
- [x] One frame at the mobile preset: `.scratch/frames/treeline-mobile.png`. The treeline does not cover a control. The back layer paints under the tiles, the bottom tab bar and the footer buttons.
- [x] The Design System has the seasonal overlay entry, and the changelog fragment exists. `## Pattern: Seasonal Overlay`; `docs-internal/changelog.d/seasonal-menu-01.md`.

For you: look at the treeline in your own theme and in one light theme. The trees must read as shadows, and the glow must not tint the tiles.

## Landed

**Not verified**

- Nothing in the list above. The World Editor and Game Viewer absence and the two-theme colors are live DOM reads, not tests in the gates.

**For you**

- For you: look at the treeline in your own theme and in one light theme. The trees must read as shadows, and the glow must not tint the tiles. Frames: `.scratch/seasonal-menu-01/frames/treeline-dark.png`, `treeline-light.png`, `treeline-forest-dark.png`, `treeline-forest-light.png`.
- In light mode the "glow" is the dark primary at 30%, so it reads as a gray haze under the trees (`treeline-light.png`). Judge whether that is the look you want.
- The treeline shrinks with a short or narrow window (full size at 1100×900 and up). On mobile it shows only in the strip around the footer (`treeline-mobile.png`).
- The Design System section has no showcase tab; it points at `#dev?view=mainMenu&date=2026-12-18` as its reference. Say if you want a showcase entry.

**Shapes for tickets 02 to 05**

- Changelog Topic: `Christmas Main Menu` (fragment bucket `Major / Added / 👤 / Christmas Main Menu`).
- `seasonFor(date)` in `src/lib/seasonSchedule.ts` returns `ActiveSeason | null`; `parseLocalDate` reads the dev `date=`.
- `SeasonalOverlay` (`src/components/seasonal/`) passes `{ depth, presents, motion }` to `christmasScene`, which returns `SceneLayers` `{ back, front }`. `front` is null today.
- Tokens `--season-snow`, `--season-flake`, `--season-shade`, `--season-shade-alpha`, `--season-glow` resolve on `[data-season-layer]`.
