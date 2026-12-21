# 07: No Context Menu After a Right Drag

Status: done
Source: close review 2026-12-20: a right drag that leaves the Local Map and is released over the panel opens the context menu on Windows (Q27, story 60).
Blocked by: 06
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk. Q27 and story 60 settle the behavior, and ticket 06's e2e helpers show how to prove it.

**What to build:** A right drag on the Local Map never ends in a context menu, wherever the pointer is let go. Today only the map blocks the menu. A drag keeps panning after it leaves the map, so a release over the panel opens the menu on Windows (spec Q27: "The context menu never opens over the map"; story 60: "a pan never ends in a menu").

- [x] After a right drag that passed the pan threshold, the next context menu is blocked wherever it fires. Only that one is blocked: a later right click outside the map opens the menu as usual. (LocalMap.test: "blocks the one context menu…", "lets a right click… open", "clears the block at the next press")
- [x] Playwright: a right drag that leaves the map and is let go over the panel opens no context menu (the event is canceled). A right click on the panel after it is not canceled. (`e2e/local-map-pan.spec.ts`; run by the spec session at close, green.)
- [x] Only the left, middle and right buttons pan. The back and forward buttons and pen barrel or eraser presses start no pan. (LocalMap.test: "starts no pan from the %s button")
- [x] Review fixes from the close: (done in the diff)
  - The e2e helper's TSDoc says "canceled", not "cancelled".
  - The Local Map test for right and middle drags names the button in its title, not the `buttons` mask.
  - The How to Play Location row uses one verb for choosing a place on the list ("Select"), not both "Select" and "A click".

## Landed

**Not verified**
- Playwright test not run: `npm run test:e2e` is outside the gates.
- The LocalMap jsdom tests ran only in prepare's affected-tests gate, not in my gate run.
- Review: own read, diff under 100 lines.

**For you**
- In the desktop app, right-drag the Local Map out over the panel and let go. Check that no menu opens, then right-click the panel and check that the menu opens.

For you: in the desktop app, right-drag the Local Map out over the panel and let go. Check that no menu opens.
