# 06: List Travel Moves the Map, and Every Button Pans

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk. Rulings Q25–Q29 settle every choice, and the full Map's menu and autoscroll handlers are the example to copy.

**What to build:** Travel from the Connected Locations list moves the Local Map to the new place, while the rows stay where they are. A right drag and a middle drag pan the map, as on the full Map (spec, rulings Q25–Q29, stories 56–62, "The hold has two anchors" and "Every mouse button pans").

- [ ] Travel from the list glides the map to the new place and clears any pan. The list's rows do not change until the turn lands. Travel from the map still holds both.
- [ ] Recenter Map is disabled only when the map and the list both show the player's place and the map is not panned. After a list click it is enabled, and it brings the list to the player's place.
- [ ] Every other event in the hold table moves both anchors, as before.
- [ ] The anchor hook's tests cover: list travel moves the map's anchor and holds the list's anchor; map travel holds both; Recenter's state while the list is held.
- [ ] The `GamePanels` harness covers: after a list click, the rows stay the same and the map marks the new place as here.
- [ ] A right drag and a middle drag pan the map. A right or middle press on a location never travels. Only a left click travels.
- [ ] No context menu opens over the map, also on a right click that does not move. A press with a button other than the left one is cancelled, so no autoscroll or paste starts.
- [ ] A drag with two buttons pressed is one drag. It ends only when every button is up, and the map does not stick to the pointer after it.
- [ ] Playwright covers: a right drag and a middle drag pan; neither press is left uncancelled (no context menu, no autoscroll); a two-button drag ends only when both are up; a right or middle press on a location never travels; a list click glides the map while the rows stay put.
- [ ] The How to Play page says that a list click moves the map and that any mouse button can drag it.

For you: travel from the list, then judge whether the map's move and the still list feel right together.
For you: pan with the right and the middle button in the desktop app. Check that no menu opens.
