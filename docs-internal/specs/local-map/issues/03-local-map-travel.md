# 03: Local Map Travel

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk. The spec's hold table settles every event that moves the camera, and the game panel tests check each row.

**What to build:** A click on a location in the Local Map, or on a row of the Connected Locations list, travels there. The camera and the list then hold until the turn commits or the player uses Recenter. A second click in the same spot never sends the player to another place (spec, "Local Map", stories 6–10, 13–15, 17, 18, 22, 23, 28 and 29).

- [x] A click on the map or a list row travels through the existing listed travel action. It appears in Since Last Turn and can be undone. — Playwright: one `Traveled to The Smithy` row after a double click; frame `03-held-dark.png`. Undo is the runner's own and is not clicked here; an undo re-anchors (`useLocalMapAnchor.test.tsx`).
- [x] After travel from the map or the list, the camera and the rows do not move. A second click at the same point adds no second listed action. — Playwright real double click on a box and on a row: one action, the same box or row under the pointer 600 ms later; `GamePanels.localMap.test.tsx` rows unchanged.
- [x] The map marks the new place as the player's, and the list marks the row the player traveled to as here. — `GamePanels.localMap.test.tsx` (`aria-current` on the box and the row).
- [x] Each row of the spec's hold table has a test. A stopped or failed turn and a choices-only run leave the camera alone. — `useLocalMapAnchor.test.tsx` (one test per row, plus a past page, a save load and an undo); `turnActions.test.tsx` and `turnRerollActions.test.tsx` assert the landing count.
- [x] The commit signal is the turn's landing, not the end of an AI wait. — new runtime `landedTurns`, raised only by a sent turn's `landed` step; zero for a choices re-roll, a stat re-roll, a Stop and a written page one that failed later.
- [x] Recenter sits beside Current Location in the running game. It never moves, and it is disabled when the camera already frames the player's place. — `GamePanels.localMap.test.tsx` (disabled, enabled after a held travel, disabled again); frame shows it at the row's right edge.
- [x] A click does nothing on the player's own place, on a locked location, while a turn runs, while the camera moves, and on a past turn. — one test each in `GamePanels.localMap.test.tsx`; each guard failed when put back.
- [x] Every click asks the one travel gate (ADR-0018). Navigation rules never refuse it (ADR-0006). — the click calls `inPlay.canEnter` at click time; a far, unconnected box travels (Playwright took a nested place).
- [ ] List rows keep one height, and a locked row shows its lock and line. — lock and line in the row by test; the height is a fixed `h-9` and not measured.
- [x] Locations, rows and Recenter work from the keyboard and have accessible names. — boxes, rows and Recenter are native buttons with names; no key press was driven.
- [x] The World Editor's In Game view has no Recenter, and its list stays text. — `LocationTabBody.test.tsx` (unchanged path: no `rows`, no `recenter`).
- [x] Playwright checks a real double click: one travel lands, and the same box stays under the pointer. It repeats the check on a list row, and taps a location at 390×844. — `e2e/local-map-travel.spec.ts`, desktop and mobile; the hold put back failed both double-click tests.
- [x] Frames show the tab after travel, with the camera held: `.scratch/frames/03-held-dark.png` and `.scratch/frames/03-held-light.png` at 1600×900. — both taken by the spec.
- [x] The player docs on changing location describe travel from the map and the list, and Recenter. — `docs/How-to-Play.md`, How to Change Location and the Location row.

For you: travel twice from the Local Map, then send an action. Judge whether the camera's move on the commit feels natural.
For you: on a real mobile device, tap locations and list rows. Judge whether they are easy to hit.

## Landed

Review: two reviewer agents against `07b1a8f5c` (diff over 100 lines). Folded in: a refused travel starts no hold, the file renamed to match its export (`GameLocationTab.tsx`), two comments and one docs line. Not folded in: one shared helper for the connected-places loop that `LocationTabBody` and `GameLocationTab` both run (small, named for later).

**Not verified**
- [ ] List rows keep one height: the row is a fixed `h-9`; no browser measure of a locked row against a plain one.
- [ ] Keyboard use: the controls are native buttons; no key press was driven.
- [ ] The camera glide has no frame sampling (ticket 02's open item). The click guard reads a 350 ms timestamp, tested in jsdom only.
- [ ] A past turn's framing has no mounted browser check; the tab-level test covers the past page's rows and boxes.

**For you**
- For you: travel twice from the Local Map, then send an action. Judge whether the camera's move on the commit feels natural.
- For you: on a real mobile device, tap locations and list rows. Judge whether they are easy to hit.
