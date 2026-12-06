# Seasonal Menu

Status: done
Status note: 2026-12-06. Tickets 01 to 06 done; last landing 888112bff. Review: spec text corrected; the presents seat, the drift color and the cap test were fixed before the close. 8 gaps deferred to the backlog. Closed red: scripts/runTests.test.mjs (it passes alone; lint green).
Spec session: seasonal-menu — spec

## Problem Statement

The main menu looks the same every day of the year. A player who opens Formamorph in December sees nothing that marks the season. The only way to change the menu's look is the color theme, and a player who picked a theme wants to keep it.

## Solution

In December the main menu wears a Christmas scene **on top of** the player's color theme. The theme stays; the scene takes its colors from it.

- 🌲 A line of fir shadows stands along the bottom of the screen, tallest at the edges, with a low glow in the theme color behind it.
- 🎄 One decorated fir stands in the bottom-left corner, with a string of lights wound down it and a star on top.
- 💡 A shallow garland of lights hangs on the top edge of the screen.
- ❄️ Light snow falls. It collects as drifts in the two bottom corners and as thin caps on top of the world tiles and the notice banner.
- 📅 The snow gets deeper each day from December 1 to December 25, then stays at full depth to December 31.
- 🎁 On December 25, presents stand in the snow at the foot of the decorated fir.

The scene is on by default. A Display setting turns it off. With reduced motion, the scene holds still: no falling snow, no twinkle.

The scene never takes a click and never moves or resizes anything on the menu.

## Rulings

| # | Ruling |
|---|---|
| Q1 | The seasonal scene is an overlay on the player's selected color theme and light or dark mode. It never replaces or changes the theme. Every scene color derives from theme tokens, apart from the warm white of bulbs, star and ribbons |
| Q2 | The base scene is the **treeline**: two rows of fir silhouettes along the bottom edge, taller toward the screen edges so the middle stays open, in front of a low glow in the theme's primary color |
| Q3 | Light snow falls over the menu. It collects as a drift in each bottom corner and as a cap on the top edge of each world tile and of the notice banner |
| Q4 | Snow depth follows the date: it grows in even steps from December 1 to full depth on December 25. Drift size and cap thickness both scale with it |
| Q5 | In a session with motion, the snow starts at 55% of the day's depth and reaches 100% over about one minute, so the player sees it collect. The still scene shows 100% at once |
| Q6 | One **feature tree** stands in the bottom-left corner: a fir with a string of lights wound side to side down it and a star on top. It stays below the first rows of world tiles at a 1440×900 window |
| Q7 | A **garland** hangs on the top edge of the screen, in front of the menu, with a shallow droop. The lights on the other firs, the garland between treetops, the cast shadows and the corner frost from the prototype are dropped |
| Q8 | On December 25, three presents stand at the foot of the feature tree. Each box stands a few pixels below the drift surface at its own position, and the drift paints over its foot. The boxes follow the drift as it grows |
| Q9 | The scene shows from December 1 to December 31, by the device's local date, every year. Outside that window nothing renders |
| Q10 | The scene is on by default. One Display setting turns seasonal scenes off. The setting covers every future season |
| Q11 | With reduced motion (the operating system preference), the scene is still: drifts, caps, trees, lights, star and presents show, with no falling snow and no twinkle |
| Q12 | The scene shows on the main menu only. It never shows in the Game Viewer, the World Editor, or any other screen |
| Q13 | The drifts and the treeline paint behind the menu's controls. The falling snow, the caps and the garland paint in front of the menu and behind every dialog. No part of the scene takes pointer events or changes layout |
| Q14 | This spec ships Christmas only, on a layer a later season can reuse: the date check is separate from the scene, so another season adds a window and a scene with no new plumbing |
| Q15 | Tests sit at two seams: the pure date-to-scene function, and one main menu render check |

## User Stories

1. As a player, I want the main menu to look festive in December, so that the game feels alive at that time of year.
2. As a player, I want the scene to keep my color theme, so that the menu still looks like my menu.
3. As a player on a light theme, I want the snow and the trees to stay visible, so that the scene works in my mode too.
4. As a player, I want fir shadows along the bottom of the menu, so that the season reads at a glance.
5. As a player, I want light falling snow, so that the menu has gentle motion and stays readable.
6. As a player, I want the snow to collect in the corners and on top of the world tiles, so that the scene feels attached to the menu.
7. As a player, I want the snow to be deeper each day I open the game, so that I notice Christmas getting closer.
8. As a player, I want to see the snow settle while I look at the menu, so that the falling snow has a visible result.
9. As a player, I want one decorated tree with lights and a star, so that the scene has a focal point.
10. As a player, I want a string of lights on the top edge, so that the top of the menu is part of the scene.
11. As a player, I want presents under the tree on December 25, so that Christmas Day looks different from the days before it.
12. As a player, I want the presents to stand in the snow, so that they do not look pasted on.
13. As a player, I want every button and tile to work exactly as before, so that the scene never costs me a click.
14. As a player, I want nothing on the menu to move or resize when the scene shows, so that my clicks land where I expect.
15. As a player who dislikes decoration, I want one setting that turns seasonal scenes off, so that I get the plain menu back.
16. As a player who turned the scene off, I want it to stay off next season too, so that I do not have to turn it off again.
17. As a player with reduced motion on, I want a still scene, so that I get the look with no movement.
18. As a player on a slow device, I want the scene to cost little, so that the menu stays responsive.
19. As a player, I want the scene to stop work when I am in a game, so that it never slows play.
20. As a player on Android, I want the scene to fit a narrow screen, so that it does not cover the menu.
21. As a player, I want the scene gone on January 1, so that the menu does not look out of date.
22. As a player with a dialog open, I want the dialog in front of the snow, so that I can read it.
23. As a player with a large library, I want the tiles to cover the trees as I scroll, so that my worlds stay the main content.
24. As a developer, I want to force any date in the dev router, so that I can check December 1, 18, 25 and 31 on any day.
25. As a developer, I want the date rule in one pure function, so that a test covers every window edge with no clock mocking in components.
26. As a developer, I want a later season to add one window and one scene, so that Halloween or New Year needs no new plumbing.

## Implementation Decisions

**Modules**

- **Season schedule** (pure, deep): takes a date, returns the active season or none, plus that season's day-driven values. For Christmas: the snow depth from 0 to 1 and whether presents show. This is the only place that knows dates.
- **Seasonal overlay host**: mounted beside the main menu. It reads the schedule, the setting, and the reduced-motion preference, and renders the active season's scene or nothing. It owns the two layers (behind the menu, in front of the menu) and the rule that nothing takes pointer events.
- **Christmas scene**: the treeline, feature tree, garland, snow, and presents. It receives depth, presents flag and motion flag from the host. It knows nothing about dates or settings.
- **Settings**: one new boolean, default on, in the Display section, following the settings off-state pattern.
- **Dev router**: a `date=YYYY-MM-DD` parameter that overrides the schedule's date on the main menu view. It is read as a local date. An invalid value falls back to the real date.
- **Mount rule**: a hidden main menu stays in the DOM, so the host does not live inside it. The host renders only while no other screen is open. The scene may show during the zoom between the menu and a screen.

**Date rule**

- Local device date. Active when the month is December. Depth is `min(day, 25) / 25`. Presents show when the day is 25.
- The host reads the date when the menu mounts and again when the window becomes visible, so a session left open over midnight catches up.

**Layers**

- The back layer renders before the menu in the tree with no z-index. The menu's root has no background of its own, so the layer shows through and the menu's controls paint over it.
- The front layer sits above the menu and below dialogs.
- Both layers are fixed, cover the viewport, and have `pointer-events: none`. Neither is part of the menu's layout.

**Colors** (from the prototype; the values that decide the look)

```css
/* light mode */
--season-snow:  color-mix(in oklab, hsl(var(--primary)) 10%, white);
--season-flake: color-mix(in oklab, hsl(var(--primary)) 65%, hsl(var(--foreground)));
--season-shade: color-mix(in oklab, hsl(var(--foreground)) 55%, hsl(var(--primary)));  /* at 20% opacity */
/* dark mode */
--season-flake: var(--season-snow);
--season-shade: color-mix(in oklab, hsl(var(--primary)) 14%, black);                  /* at 72% opacity */
```

- The glow behind the treeline is the primary color at 30% in light mode and 16% in dark mode, fading to nothing upward.
- Bulbs alternate between the theme's primary color and a warm white. The star and the ribbons use the warm white.
- The warm white is the same in light and dark mode, with no edge ring. In light mode it is 1.3:1 against the page. The user compared it with a ring and with an amber fill and picked it (2026-12-06).

**Snow**

- About 90 flakes on desktop, radius 1 to 3.2 px, on one canvas. Fewer on a narrow screen.
- Drift size comes from depth (from the prototype): left drift `110 + 300·d` wide and `14 + 100·d` tall, right drift `90 + 250·d` wide and `18 + 120·d` tall, in CSS pixels.
- Cap thickness is `2 + 8·d` px. A cap follows its surface as the list scrolls and is not drawn while its surface is scrolled out of the list's visible area.
- Surfaces opt in to a cap with a marker attribute. The prototype used class selectors; the build must not.
- The presents read the same drift shape the canvas draws, so they sit on the surface at any depth.
- In light mode the snow color is 1.15:1 against the page. Drifts and caps have no edge line. The user compared a 1 px edge (1.91:1) with no edge and picked no edge (2026-12-06).
- The still scene also redraws caps when tiles mount or finish a transition, coalesced into one frame.
- The settle runs once per app session. Its clock starts when the scene first shows with motion, so a return from another screen does not restart it at 55%.
- Paint order: back layer is treeline, feature tree, presents, drifts. Front layer is snowfall and caps, then the garland.

**Performance and lifecycle**

- Motion runs on `requestAnimationFrame`. It stops when the menu is hidden, when the document is hidden, and when another view is open.
- The still scene draws on mount, on resize, and on scroll of the tile list. It runs no frame loop.
- Every timer, listener and frame request is released at unmount.

**Copy and docs**

- The setting's label and hint are written from the Writing Guide at build time. This spec holds no player-facing strings.
- The Design System gets an entry for the seasonal overlay and its color derivation.
- The changelog gets one group. Each ticket adds one short entry for what it ships, under the Topic that ticket 01 names, so every entry is true on the day it lands.
- The season color tokens resolve in both layers.

**No export-shape change.** The setting lives in Settings. Worlds and saves are untouched.

## Testing Decisions

A good test here checks what a player or a caller can observe: which season a date gives, and whether the scene is present on the menu. It never checks canvas pixels, particle positions, or internal state.

- **Season schedule** (unit): November 30 gives no season. December 1 gives Christmas at depth 1/25. December 18 gives 18/25. December 25 gives full depth with presents. December 26 gives full depth with no presents. December 31 is still active. January 1 gives no season. Prior art: the pure-function suites beside the turn pipeline and the map background helpers.
- **Main menu render check** (one test): with a December date the overlay is in the document; with the setting off it is not; outside the window it is not; its layers have `pointer-events: none`; with reduced motion the still scene renders. Prior art: the main menu test harness.
- **No layout shift**: jsdom has no layout, so a rectangle read there is all zeros. The render check asserts that both layers are outside the menu's layout and that a menu control keeps its parent and index with the overlay on and off. The rectangles of the Settings button and the first world tile are read in the live preview at 1440×900, on a December date and outside December, and each ticket's landing notes quote them.
- **Motion** is not covered by the gates. It needs Playwright per-frame sampling if a claim about it is ever made. The Browser pane does not run animation.

## Out of Scope

- Any season other than Christmas. Halloween, New Year, autumn and spring are later specs.
- A southern-hemisphere variant, or a snow-free Christmas scene.
- A per-season on/off list. One setting covers all seasons.
- Seasonal changes to the Game Viewer, the World Editor, the site, or the landing page.
- Sound.
- Seasonal changes to the color themes themselves.

## Further Notes

- **Prototype:** branch `prototype/seasonal-menu`, last commit `f6dc4eb38`, worktree `.claude/worktrees/prototype-seasonal-menu`. Launch entry `prototype-seasonal-menu`, then `http://localhost:5352/#dev?view=mainMenu`. The pink bar changes theme, mode, motion and date.
- **Question it settled:** what a seasonal layer over the color theme should look like. Three rounds. Round 1 picked the treeline over cast shadows and a still-only scene. Round 2 compared four light placements. Round 3 is the pick: feature tree plus top garland, with presents seated in the drift.
- **Checked in the prototype:** static frames at 1440×900 in dark graphite, dark purple and dark forest, and round 1 in light graphite.
- **Not checked:** light mode for the final scene, the motion itself, a narrow screen, and the cost on a slow device. The build must check these.
- The prototype is throwaway code. Rewrite it; do not promote it.

**What the build learned**

- **Tests beyond Q15's two seams.** The tickets' acceptance criteria asked for unit tests of the drift shape, the feature tree position and the present seats, and for render tests of the snow's frame loop and cleanup. Those tests are in scope. Q15 names the two seams every ticket must pass through; it does not forbid a unit test of a pure function.
- **Scene scale.** The treeline, the feature tree, the drifts and the presents share one scale: full size at a 1100×900 window, smaller below it, and up to 1.2× on a larger one. The drifts once stopped at 1×, which left the right-hand present past the drift's end on a large window; the close review found it.
- **Present seats.** A box's foot is never below the window's bottom edge. Where the snow is thinner than the sink, the box stands on the ground and the snow rises around it.
- **Snow shadow.** Drifts and caps carry a soft black shadow at 30%, as in the prototype. It is the scene's second fixed color, besides the warm white (Q1). The user's "no edge" pick was made on frames that had this shadow.
- **Theme switch.** The drifts redraw when the theme or the mode changes. On mobile the treeline shows only around the footer, and the footer and account button cover most of the presents.
- **Caps move into their surfaces (ticket 06).** The user saw the caps trail the tiles on scroll, because one fixed canvas draws them a frame or more after the browser scrolls. The user picked the clean fix: each cap is an element inside its surface. Ticket 06 replaces the canvas caps, the per-frame slide measure, and the cap lines under Snow above ("A cap follows its surface as the list scrolls…").
- **First-row caps (ticket 06).** The tile list clips at its top edge, so the list reaches 12 px up into the gap under the banner while a season is active, and a scroll-linked CSS clip removes that band as the list scrolls. A first-row cap vanishes at once when the list scrolls, where the canvas cap shrank. Firefox has no scroll timelines: there the list keeps its edge and first-row caps are clipped. This is accepted; the desktop and Android apps are Chromium. A dragged tile can rise 12 px higher while the room is open.
- **Canvas caps are gone (ticket 06).** The cap lines under Snow in Implementation Decisions ("A cap follows its surface…", "The still scene also redraws caps…", the "A sliding tile" note below) describe the canvas caps that ticket 06 replaced. The snowfall canvas now draws flakes only.
- **A dragged tile.** While a tile is carried, its empty slot wears no cap, and the drag ghost wears none.
- **A sliding tile.** Caps are measured on every frame only while an element is in a transition that moves or resizes it. The still scene runs a frame loop for the length of that slide and no longer. This narrows the "no frame loop" rule of the still scene.
- **Light mode.** The glow is the dark primary at 30%, so it reads as a gray haze. The feature tree is a little darker than the treeline (shade alpha 0.25 against 0.2).
- **Setting.** The label is "Seasonal Scenes" in Settings, Display, Appearance. It has no environment twin.
- **Dev router.** The Design System entry has no showcase tab. It points at the main menu view with a forced date.
- **Changelog.** The Topic is "Christmas Main Menu".
