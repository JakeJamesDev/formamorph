# 03: Local Map Travel

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk. The spec's hold table settles every event that moves the camera, and the game panel tests check each row.

**What to build:** A click on a location in the Local Map, or on a row of the Connected Locations list, travels there. The camera and the list then hold until the turn commits or the player uses Recenter. A second click in the same spot never sends the player to another place (spec, "Local Map", stories 6–10, 13–15, 17, 18, 22, 23, 28 and 29).

- [ ] A click on the map or a list row travels through the existing listed travel action. It appears in Since Last Turn and can be undone.
- [ ] After travel from the map or the list, the camera and the rows do not move. A second click at the same point adds no second listed action.
- [ ] The map marks the new place as the player's, and the list marks the row the player traveled to as here.
- [ ] Each row of the spec's hold table has a test. A stopped or failed turn and a choices-only run leave the camera alone.
- [ ] The commit signal is the turn's landing, not the end of an AI wait.
- [ ] Recenter sits beside Current Location in the running game. It never moves, and it is disabled when the camera already frames the player's place.
- [ ] A click does nothing on the player's own place, on a locked location, while a turn runs, while the camera moves, and on a past turn.
- [ ] Every click asks the one travel gate (ADR-0018). Navigation rules never refuse it (ADR-0006).
- [ ] List rows keep one height, and a locked row shows its lock and line.
- [ ] Locations, rows and Recenter work from the keyboard and have accessible names.
- [ ] The World Editor's In Game view has no Recenter, and its list stays text.
- [ ] Playwright checks a real double click: one travel lands, and the same box stays under the pointer. It repeats the check on a list row, and taps a location at 390×844.
- [ ] Frames show the tab after travel, with the camera held: `.scratch/frames/03-held-dark.png` and `.scratch/frames/03-held-light.png` at 1600×900.
- [ ] The player docs on changing location describe travel from the map and the list, and Recenter.

For you: travel twice from the Local Map, then send an action. Judge whether the camera's move on the commit feels natural.
For you: on a real mobile device, tap locations and list rows. Judge whether they are easy to hit.
