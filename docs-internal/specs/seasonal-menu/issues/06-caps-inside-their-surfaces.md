# 06: Caps Inside Their Surfaces

Status: ready-for-agent
Source: close review 2026-12-06: snow caps lag behind their tiles while the main menu scrolls
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: the ticket has a `For you:` line (how the caps look and move on scroll and drag), and it replaces a draw path that three earlier fixes depend on.

## What to build

A snow cap moves with its surface at no lag: on scroll, while a tile slides, and during a drag.

Today one fixed canvas in the front layer draws every cap. The browser scrolls the tiles first and the canvas redraws later, so the caps trail the tiles. The user picked the clean fix: each cap becomes an element inside its own surface.

- **Cap element:** each surface that carries the cap marker gets one cap, drawn as a child of that surface on its top edge. The browser moves it with the surface. No script measures a cap's position.
- **Shape:** the same uneven cap as today: thickness from depth (`2 + 8·d` px), bumps fixed per surface, the snow color token, the soft shadow, and no edge line.
- **Settling:** with motion, cap thickness follows the session's settle (55% to 100%). The still scene shows full thickness at once.
- **Clipping:** a cap on the first row of a list still shows above the list while the list is not scrolled, and no cap shows above the list's visible area once it is scrolled. The tile's own rounded corners or overflow rule must not cut the cap off.
- **Dragged tile:** the carried tile's empty slot shows no cap. The drag ghost shows none.
- **Removed:** the cap drawing and cap measuring on the snowfall canvas, the per-frame measure during a slide, the transition tracking, the mutation observer for caps, and the scroll listener. The snowfall canvas keeps only the flakes. With the motion flag off, the snowfall renders no canvas work at all.
- **Pointer events and layout:** a cap takes no pointer events and changes no surface's size or position.
- **Marker:** surfaces still opt in with the marker attribute. Use the shared constant for it in every surface, not a repeated string.

## Acceptance criteria

- [ ] A render test: each marked surface holds exactly one cap element, and an unmarked surface holds none.
- [ ] A render test: with a drag in progress, the carried tile's slot and the drag ghost hold no cap. Prove the guard bites.
- [ ] A render test: cap thickness is greater at depth 1 than at depth 0.2, and with motion it is smaller at the start of the settle than at the end.
- [ ] No cap code remains on the snowfall canvas: the still scene adds no scroll listener, no transition listener and no mutation observer. A test reads the listener and observer counts, as the existing unmount test does.
- [ ] The unmount test still passes with motion on and off.
- [ ] Rectangles in the live preview at 1440×900, December 25 and November 30: the Settings button and the first world tile are equal on both dates. Quote them in the Landed notes.
- [ ] Per-frame sampling with Playwright during a wheel scroll of the tile list: in every sampled frame, each cap's top edge is at the same offset from its tile's top edge. Report the frame count and the largest offset difference (it must be 0).
- [ ] Frames at 1440×900, December 25, dark and light: `.scratch/seasonal-menu-06/frames/caps-dark.png`, `caps-light.png`, and `caps-scrolled.png` with the list scrolled by half a row.
- [ ] One frame at the mobile preset: `.scratch/seasonal-menu-06/frames/caps-mobile.png`.
- [ ] The Design System entry describes the caps as elements inside their surfaces and drops the measuring rules. The changelog needs no new entry: the scene is unreleased and the snow entry stays true.

For you: scroll the main menu on a December date, drag a tile, and drop it on another. Say if any cap trails, jumps or is cut off.
