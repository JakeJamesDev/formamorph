# 04: Local Map Panning

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk. Rulings Q14–Q24 settle every choice, and the touch-gesture check is a fact to find, not a judgment.

**What to build:** The player drags the Local Map to look past the frame. A mouse drag pans on desktop, and a two-finger drag pans on touch. The wheel and a one-finger drag keep scrolling the panel. Every event that re-anchors the camera brings the view back (spec, rulings Q14–Q24, stories 44–55, "Panning, no zoom" and the decisions under it).

Start with the risk in the spec's Further Notes. Find how the map library handles one-finger and two-finger touch, and whether it can pan with no zoom. Record what you find in `## Landed`.

- [x] A mouse drag pans the map. A drag that ends on a location, or on the player's place, does not travel. (e2e: drag from the pane to a box, and a drag from and to one box; the second fails with the click check removed)
- [x] The wheel over the map scrolls the panel, and the map's zoom never changes. (e2e: wheel event stays unprevented, camera and zoom unchanged)
- [x] On touch, a two-finger drag pans the map. A one-finger drag scrolls the tab, and a two-finger gesture never zooms. (e2e at 390×844 with CDP touches: two fingers pan, spreading never zooms, one finger scrolls the tab; not run on a real device)
- [x] A pan stops at the box around every location, plus a margin of half the view on each side. A pure function beside the framing rule computes the limits and has unit tests: a world that fits the view, a wide world, a tall world, the mobile zoom. (`localMapPanLimits` tests; e2e reads the node box after 12 drags each way)
- [x] Each event in the hold table that re-anchors the camera also clears a pan, a landed turn at the same place included. Travel from the map or the list keeps the pan. The anchor hook's tests cover each row. (`useLocalMapAnchor` reframe tests, one per row, plus paging between earlier turns)
- [x] Recenter is enabled after a pan, also at the player's place, and glides back. It is disabled only when the camera shows the framed view of the player's place. (e2e: enabled after a pan, camera back within 1 px, disabled again)
- [x] A past turn's map pans. Paging to another turn clears the pan. (e2e: pan on a past page, then Next page disables Recenter)
- [x] A re-anchor during a drag waits for the release, then glides. (e2e: a turn lands mid-drag, camera holds, then returns on release)
- [x] A pan sets no click guard. A click right after a drag ends travels normally. (e2e: click after a short drag travels)
- [x] Desktop shows a grab cursor over the map's empty space, and a grabbing cursor during a drag. (e2e: computed cursor)
- [x] The Connected Locations list does not change on a pan. (e2e: row texts equal before and after)
- [x] Playwright covers: a drag pans and does not travel, also when it ends on a location; the wheel scrolls the panel; two fingers pan and one finger scrolls at 390×844; the limits hold; Recenter is enabled after a pan and glides back; a turn that lands mid-drag waits for the release; a past turn pans. (`e2e/local-map-pan.spec.ts`, 14 tests, all green)
- [x] Frames: `.scratch/frames/04-panned-dark.png` and `.scratch/frames/04-panned-light.png` at 1600×900, with the map panned away and Recenter enabled. (`.scratch/local-map-04/frames/04-panned-dark.png`, `.scratch/local-map-04/frames/04-panned-light.png`)
- [x] The How to Play page names both pan gestures beside travel from the map. The changelog's Local Map entry says the map pans. (How to Play travel paragraph and Location row; fragment `local-map-04.md`)

For you: drag the Local Map in Emberwatch and Veilwood. Judge whether the pan limits feel right.
For you: on a real mobile device, pan with two fingers and scroll with one. Judge whether the tab still scrolls easily.

## Landed

**Library finding.** The map library cannot pan this way. With `panOnDrag` on, one finger pans, so the tab's scroll is lost. With `zoomOnPinch` off, its filter drops any touch that starts with more than one finger, so two fingers pan nothing. The pan is our own pointer handling in `LocalMap.tsx`, with the library's pan, zoom and wheel all off. A mouse press is followed on the window, so a drag that leaves the map keeps panning.

**Review.** Two reviewer agents ran against Base. Folded in: paging between two earlier turns at one place now clears the pan (the hook takes the viewed page); the pan threshold equals the click threshold, so no drag also travels; a lost mouse release no longer leaves a drag holding the camera. A press on the Map Background started the browser's own image drag; the map now blocks `dragstart`.

**Not verified**
- [ ] Two-finger pan on a real phone: Playwright's synthetic touches cannot show a browser that starts a scroll when the first finger moves before the second lands.
- [ ] Paging between two earlier turns at one place has a unit test only, no browser test.

**For you**
- Drag the Local Map in Emberwatch and Veilwood. Judge whether the pan limits feel right.
- On a real mobile device, pan with two fingers and scroll with one. Judge whether the tab still scrolls easily.
