# 04: Local Map Panning

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk. Rulings Q14–Q24 settle every choice, and the touch-gesture check is a fact to find, not a judgment.

**What to build:** The player drags the Local Map to look past the frame. A mouse drag pans on desktop, and a two-finger drag pans on touch. The wheel and a one-finger drag keep scrolling the panel. Every event that re-anchors the camera brings the view back (spec, rulings Q14–Q24, stories 44–55, "Panning, no zoom" and the decisions under it).

Start with the risk in the spec's Further Notes. Find how the map library handles one-finger and two-finger touch, and whether it can pan with no zoom. Record what you find in `## Landed`.

- [ ] A mouse drag pans the map. A drag that ends on a location, or on the player's place, does not travel.
- [ ] The wheel over the map scrolls the panel, and the map's zoom never changes.
- [ ] On touch, a two-finger drag pans the map. A one-finger drag scrolls the tab, and a two-finger gesture never zooms.
- [ ] A pan stops at the box around every location, plus a margin of half the view on each side. A pure function beside the framing rule computes the limits and has unit tests: a world that fits the view, a wide world, a tall world, the mobile zoom.
- [ ] Each event in the hold table that re-anchors the camera also clears a pan, a landed turn at the same place included. Travel from the map or the list keeps the pan. The anchor hook's tests cover each row.
- [ ] Recenter is enabled after a pan, also at the player's place, and glides back. It is disabled only when the camera shows the framed view of the player's place.
- [ ] A past turn's map pans. Paging to another turn clears the pan.
- [ ] A re-anchor during a drag waits for the release, then glides.
- [ ] A pan sets no click guard. A click right after a drag ends travels normally.
- [ ] Desktop shows a grab cursor over the map's empty space, and a grabbing cursor during a drag.
- [ ] The Connected Locations list does not change on a pan.
- [ ] Playwright covers: a drag pans and does not travel, also when it ends on a location; the wheel scrolls the panel; two fingers pan and one finger scrolls at 390×844; the limits hold; Recenter is enabled after a pan and glides back; a turn that lands mid-drag waits for the release; a past turn pans.
- [ ] Frames: `.scratch/frames/04-panned-dark.png` and `.scratch/frames/04-panned-light.png` at 1600×900, with the map panned away and Recenter enabled.
- [ ] The How to Play page names both pan gestures beside travel from the map. The changelog's Local Map entry says the map pans.

For you: drag the Local Map in Emberwatch and Veilwood. Judge whether the pan limits feel right.
For you: on a real mobile device, pan with two fingers and scroll with one. Judge whether the tab still scrolls easily.
