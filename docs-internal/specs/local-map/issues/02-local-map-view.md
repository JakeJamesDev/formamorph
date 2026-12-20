# 02: Local Map View

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk. The prototype settled the look and the framing rule (Q11, Q12), and the framing function is pure and tested.

**What to build:** The Location tab shows the **Local Map**: the player's place and its Connected Locations in the author's layout, at a size where names read. It follows the player at once. Travel from it is ticket 03, so here its locations are not controls (spec, "Local Map", stories 1–5, 11, 12, 16–21, 24–27 and 29–32).

The prototype is on branch `prototype/location-minimap`. Use it for the look and the numbers, not as code to copy. The spec's Further Notes say what it got wrong.

- [x] A pure framing function returns the viewport by the spec's three steps. Tests cover Connections only, no Connections, a top-level place with none, one far Connection, a set that fits, each axis clamped alone, and the mobile zoom. — `localMapFrame.test.ts`, 9 tests; two put-back bugs failed them.
- [x] The map draws the author's layout, arrows and Map Background, and marks the player's place. A world with no arranged canvas uses the fallback layout. — frames; the fallback layout runs through `buildLocationCanvas`, no separate test.
- [x] Entity badges and strangers follow the full Map's rules. A locked location shows its lock and its line. — `LocalMap.test.tsx` badge test; the roster comes from the full Map's `mapRoster`. Lock name tested.
- [x] Node parts that both maps need are shared, and the full Map's behavior and tests do not change. — `mapNodeParts.tsx`; the 16 `LocationMap` tests pass unchanged.
- [x] The map is 200 px tall, or 340 px on mobile, where a location box draws about 40 px tall. — DOM read: 200 px at 1600×900, 340 px at 390×844. Box height at the smallest zoom tested in `localMapFrame.test.ts` (26 and 40 px).
- [x] The map does not pan or zoom, and the wheel or a touch drag over it scrolls the panel. — Playwright wheel over the map scrolled the panel (scrollTop 0 to 18); pane `touch-action` reads `pan-y`.
- [ ] When the player's place changes from any cause, the camera moves there in 350 ms, or at once with reduced motion.
- [ ] A past turn frames that turn's place, dimmed.
- [x] A world with one location shows no map. The World Editor's In Game view keeps today's tab. — `LocalMap.test.tsx`; the World Editor path passes no map (`InPlayPane` unchanged).
- [x] The tab's order is Current Location, the map, the Connected Locations list, then the description. The list stays text here. — `LocationTabBody.test.tsx`.
- [x] A screen reader gets each location's name, with the player's place announced as current. — `LocalMap.test.tsx`: names, `aria-current`, lock line in the name, arrows hidden.
- [x] Every screenshot shows readable names: Emberwatch and Veilwood at 1600×900 in both themes, and Emberwatch at 390×844 in dark. Files: `.scratch/frames/02-<world>-<theme>.png` and `.scratch/frames/02-emberwatch-mobile.png`. — `.scratch/frames/02-*.png`, five frames.
- [x] The player docs on the Location tab describe the map. — `docs/How-to-Play.md`, Location row.

For you: open the Location tab in Veilwood and Emberwatch. Judge whether the short map shows enough around you.
For you: open it on a real mobile device and judge the height.

## Landed

Review: two reviewer agents against `8f7c1dd13` (diff over 100 lines). Folded in: touch scroll over the map, the redundant cast, the lint suppression, magic zoom constants. Not folded in: the shared graph hook between the two maps (the buildLocationCanvas memo, node mapping and lock text repeat in `LocalMap.tsx` and `LocationMap.tsx`).

**Not verified**
- [ ] When the player's place changes from any cause, the camera moves there in 350 ms: only the reduced-motion jump has a test. The glide has no frame sampling.
- [ ] A past turn frames that turn's place, dimmed: the dimmed class and the place passed in are by reading; no mounted past-page test.
- [ ] Touch drag on a real device: the pane's `touch-action` reads `pan-y` in a desktop browser only.

**For you**
- For you: open the Location tab in Veilwood and Emberwatch. Judge whether the short map shows enough around you.
- For you: open it on a real mobile device and judge the height.
- Spec question: a past turn draws no entity badges, because the roster is the present one. Q7 and Q8 do not say. Frames: `.scratch/local-map-02/frames/02-emberwatch-dark.png`.
