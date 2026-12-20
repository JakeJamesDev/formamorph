# 02: Local Map View

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk. The prototype settled the look and the framing rule (Q11, Q12), and the framing function is pure and tested.

**What to build:** The Location tab shows the **Local Map**: the player's place and its Connected Locations in the author's layout, at a size where names read. It follows the player at once. Travel from it is ticket 03, so here its locations are not controls (spec, "Local Map", stories 1–5, 11, 12, 16–21, 24–27 and 29–32).

The prototype is on branch `prototype/location-minimap`. Use it for the look and the numbers, not as code to copy. The spec's Further Notes say what it got wrong.

- [ ] A pure framing function returns the viewport by the spec's three steps. Tests cover Connections only, no Connections, a top-level place with none, one far Connection, a set that fits, each axis clamped alone, and the mobile zoom.
- [ ] The map draws the author's layout, arrows and Map Background, and marks the player's place. A world with no arranged canvas uses the fallback layout.
- [ ] Entity badges and strangers follow the full Map's rules. A locked location shows its lock and its line.
- [ ] Node parts that both maps need are shared, and the full Map's behavior and tests do not change.
- [ ] The map is 200 px tall, or 340 px on mobile, where a location box draws about 40 px tall.
- [ ] The map does not pan or zoom, and the wheel or a touch drag over it scrolls the panel.
- [ ] When the player's place changes from any cause, the camera moves there in 350 ms, or at once with reduced motion.
- [ ] A past turn frames that turn's place, dimmed.
- [ ] A world with one location shows no map. The World Editor's In Game view keeps today's tab.
- [ ] The tab's order is Current Location, the map, the Connected Locations list, then the description. The list stays text here.
- [ ] A screen reader gets each location's name, with the player's place announced as current.
- [ ] Every screenshot shows readable names: Emberwatch and Veilwood at 1600×900 in both themes, and Emberwatch at 390×844 in dark. Files: `.scratch/frames/02-<world>-<theme>.png` and `.scratch/frames/02-emberwatch-mobile.png`.
- [ ] The player docs on the Location tab describe the map.

For you: open the Location tab in Veilwood and Emberwatch. Judge whether the short map shows enough around you.
For you: open it on a real mobile device and judge the height.
