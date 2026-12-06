# 06: Caps Inside Their Surfaces

Status: ready-for-human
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

- [x] A render test: each marked surface holds exactly one cap element, and an unmarked surface holds none. `SeasonCap.test.tsx` › "give each marked surface exactly one cap…" (three tiles and the banner), "leave unmarked surfaces bare…", "mark nothing outside a season".
- [x] A render test: with a drag in progress, the carried tile's slot and the drag ghost hold no cap. Prove the guard bites. `LibraryTileGrid.unmount.test.tsx` › "takes the snow cap off the carried tile…". With `id !== activeId` removed it went red (`['loose', 'gF']` against `['loose']`).
- [x] A render test: cap thickness is greater at depth 1 than at depth 0.2, and with motion it is smaller at the start of the settle than at the end. `SeasonCap.test.tsx` › "grow thicker with depth", "settle from thinner to full with motion…".
- [x] No cap code remains on the snowfall canvas: the still scene adds no scroll listener, no transition listener and no mutation observer. A test reads the listener and observer counts, as the existing unmount test does. `Snow.test.tsx` › "watches no scroll, transition or document change for the snowfall" (motion on and off); a reinstated scroll listener turned it red. The still scene renders no snowfall canvas at all.
- [x] The unmount test still passes with motion on and off. `Snow.test.tsx` › "leaves no frame request, timer, listener or observer behind at unmount" (both). The cap settle timer has its own: "leave no settle timer behind when they unmount mid-settle", red with the cleanup removed.
- [x] Rectangles in the live preview at 1440×900, December 25 and November 30: the Settings button and the first world tile are equal on both dates. Playwright, both dates: Settings `1384,8,40,40`, first tile `16,154,337.25,190`, banner `16,72,1408,70`, scroll bar track `1430,154,10,674`. Max scroll 134 px on both.
- [x] Per-frame sampling with Playwright during a wheel scroll of the tile list: in every sampled frame, each cap's top edge is at the same offset from its tile's top edge. Report the frame count and the largest offset difference (it must be 0). Still scene: 98 frames, 16 caps a frame, 14 scroll positions up to 134 px, largest difference 0 (every offset −10 px). With motion: 118 frames, spread within each frame 0; the offset moves only with the settling thickness (5 heights).
- [x] Frames at 1440×900, December 25, dark and light: `.scratch/seasonal-menu-06/frames/caps-dark.png`, `caps-light.png`, and `caps-scrolled.png` with the list scrolled by half a row. Half a row is 103 px.
- [x] One frame at the mobile preset: `.scratch/seasonal-menu-06/frames/caps-mobile.png`.
- [x] The Design System entry describes the caps as elements inside their surfaces and drops the measuring rules. The changelog needs no new entry: the scene is unreleased and the snow entry stays true. Caps, Room Above a List, Still Scene and Cost bullets, and the file table.

For you: scroll the main menu on a December date, drag a tile, and drop it on another. Say if any cap trails, jumps or is cut off.

## Landed

First-row caps follow the spec session's option A: a capped list opens 12 px of room above its first row, and a CSS scroll timeline closes it on the first pixel of scroll (`.scratch/seasonal-menu-06/frames/caps-band-6px.png`, `caps-band-40px.png`). The room exists only while the tiles carry the marker: the Entities tab's grid on December 25 reads padding `0px`, clip `none`, and no room attribute. Clicks in the room and on a cap reach what lies under them (a DOM hit read lands on the banner row). A wheel over the scroll bar gutter still scrolls the list.

**Not verified**

- Firefox: it has no scroll timelines, so the list keeps today's edge and the first row's caps are clipped (accepted). Checked by forcing the branch in Chromium: with the `@supports` rules deleted, padding reads `0px` and the first cap's top (147.3) sits above the list edge (154). Frame: `.scratch/seasonal-menu-06/frames/caps-fallback.png`. Not run in Firefox itself.
- A drag and a tile slide were not sampled per frame; only the wheel scroll was. Caps are children of the tiles, so they move with them by construction.
- The drag clamp and the folder zoom read the list's box, which is 12 px taller while the room is open. A dragged tile can rise 12 px higher, into the toolbar's or folder header's bottom padding. Not checked live.

**For you**

- Scroll the main menu on a December date, drag a tile, and drop it on another. Say if any cap trails, jumps or is cut off.
- In light mode the caps stay faint, as ruled: `.scratch/seasonal-menu-06/frames/caps-light.png`.
- Scroll the list by a pixel: the first row's caps vanish at once rather than shrink, unlike the canvas caps.
