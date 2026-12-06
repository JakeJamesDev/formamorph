# 03: Snow

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: the ticket has a `For you:` line (how the snowfall feels), and it runs a frame loop whose leaks the gates do not show.

## What to build

Snow on the December menu (Q3, Q4, Q5, Q11, Q13).

- **Falling snow:** about 90 flakes on desktop and fewer on a narrow screen, on one canvas in the front layer.
- **Drifts:** one in each bottom corner, in the back layer, so the menu's corner buttons paint over them. Size follows depth, with the numbers in the spec's Snow section.
- **Caps:** a thin, uneven cap on the top edge of each world tile and of the notice banner, in the front layer. Thickness follows depth. A surface opts in with a marker attribute. A cap follows its surface as the list scrolls and is not drawn while the surface is scrolled out of the list's visible area.
- **Drift shape:** one function gives the drift's height at a distance from the screen edge. The canvas draws from it. Ticket 05 reads it to seat the presents, so this ticket owns it.
- **Settling:** with motion, a session starts at 55% of the day's depth and reaches 100% over about one minute. The still scene shows 100% at once.
- **Still scene:** with the host's motion flag off, no flake falls and no frame loop runs. Drifts and caps redraw on mount, on resize, and on scroll of the tile list.
- **Lifecycle:** the frame loop stops when the menu is hidden, when the document is hidden, and when another view is open. Unmount releases every timer, listener and frame request.

## Acceptance criteria

- [x] A test of the drift shape function: height is zero at and past the drift's width, greatest at the screen edge, and never rises with distance. `snowDepth.test.ts` › `driftHeight`, both sides, five depths.
- [x] A render test with the motion flag off: no frame request is pending after mount. `Snow.test.tsx` › "requests no frame with the motion flag off".
- [x] A render test: after unmount, no frame request, timer or listener of the scene remains. Prove the guard bites by removing one cleanup and seeing the test fail. `Snow.test.tsx` › "leaves no frame request, timer, listener or observer behind at unmount", both motion states. Five cleanups removed one at a time (still-frame cancel, loop-frame cancel, observer disconnect, transitionend removal, drift resize removal): each turned the test red.
- [x] Caps draw only for surfaces that carry the marker attribute; the world tiles and the notice banner carry it. A DOM read. Live preview, December 25: 9 marked surfaces, the 8 world tiles plus the event banner. `Snow.test.tsx` › "caps only the surfaces that carry the marker".
- [x] With the tile list scrolled, no cap draws above the list's visible area: a frame at `.scratch/frames/snow-scrolled.png`. Still scene, 800×600: the 12 px strip above the list holds 0 painted pixels at scrollTop 60, and 5872 at scrollTop 0 (the first row's caps).
- [x] Frames at 1440×900 in dark and light mode with the date forced to December 5 and December 25: `.scratch/frames/snow-dec05-dark.png`, `snow-dec05-light.png`, `snow-dec25-dark.png`, `snow-dec25-light.png`. The drifts and caps are deeper on the 25th. Settled frames, Playwright clock 65 s on. Settings button `[1384,8,40,40]` and first tile `[16,154,337,190]` on both dates and on November 30.
- [x] In light mode the flakes and the caps are visible against the page: read the computed flake color and the page color and report the contrast. Flakes rgb(35,39,46) on page rgb(246,247,248): 13.97:1. Snow fill rgb(231,231,233): 1.15:1, so drifts and caps got a 1 px `--season-snow-edge` (1.91:1 against the page).
- [x] One frame at the mobile preset: `.scratch/frames/snow-mobile.png`. No drift covers a control. 375×812: the drifts sit in the back layer, under the bottom nav and the corner buttons.
- [x] The corner buttons of the menu paint over the drifts: a frame crop at `.scratch/frames/snow-corner.png`.
- [x] The Design System entry covers snow, depth and the cap marker. The changelog fragment covers snow, folded into the unreleased Seasonal Menu entry. Design-System "Pattern: Seasonal Overlay" › Snow; fragment `docs-internal/changelog.d/seasonal-menu-03.md` under the Topic "Christmas Main Menu".

For you: watch the menu for one minute on a December date. Judge the snowfall's speed and density, and whether you can see the drifts grow.
For you: open the menu on a slow device or with other work running, and say if the menu still feels responsive.

## Landed

**Not verified**

- Every criterion above is verified.

**For you**

- For you: watch the menu for one minute on a December date. Judge the snowfall's speed and density, and whether you can see the drifts grow.
- For you: open the menu on a slow device or with other work running, and say if the menu still feels responsive.
- Snow edge in light mode: compare row A (no edge) with row B (1 px `--season-snow-edge`) in `.scratch/seasonal-menu-03/frames/snow-edge-compare.png`. "No edge" is a one-line change: set the light value of `--season-snow-edge` to `transparent` in `src/index.css`.
