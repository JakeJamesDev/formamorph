# 04: A Past Page Stays in Its Own Place

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Both faults are reproduced, and Q8, D7, D10 and Weather Q28 settle each result.

**What to build:** A past page shows the place where its turn happened, also when that place is off now. Its Location tab lists the exits and locks of that turn (Q8).

**The faults.** Page 1 was in the Mill. The Mill's Enabled gate has since failed, and the player stands in the Yard. Page 1 paints the Yard, reads the Yard's Sheltered flag, plays the Yard's ambient sound and names the Yard in the Location tab. A place that was open at page 1 and is locked now also shows as locked on page 1.

Every reader finds the page's place in the page's own In-Play World, which Viewed Gates gives. The readers move together, so the backdrop and the tab never show two places:

- the backdrop, its weather mask and the Sheltered flag;
- the ambient sound;
- the Location tab: the place, the Local Map, the Connected Locations list and the lock lines.

**What stays:** the weather foreground follows the live game. The clock's tip reads the same place as the tab. The Local Map of a past page shows no characters and allows no travel (Local Map Q8). The full map window keeps the current place.

It waits for ticket 02 because both edit the panels file.

- [x] A past page in a place that is off now shows that place in the backdrop, the Sheltered flag, the weather mask, the ambient sound and the Location tab. One case checks all five, with a control where the place is still on. (`viewedGates.places.test.tsx`, "on all five surfaces", off and still-on (control))
- [x] The Location tab of a past page shows a place as open that was open then and is locked now, and the reverse. The Local Map and the list agree. (same file, "lists the exits and locks of that turn, on the list and the Local Map" and its latest-page control)
- [x] A lock line on a past page gives that turn's reason, with resolved names. (same file, "gives the reason of the turn on page N" (a parent lock on page 1, the Shed's own line on page 2) and the placeholder cases. See Not verified)
- [x] An exit to a place that was off at that turn is absent on that page, and an exit to a place that is off now but was on then is listed. (same file, the list-and-map exits case: Cellar is absent and Annex is listed)
- [x] Travel stays off on a past page, from the map and from the list. (same file, "allows no travel from the map or the list")
- [x] The Local Map of a past page shows no characters. (same case, with a latest-page control that shows the character badge)
- [x] A turn with no recorded location, and a turn whose place the world no longer has, show the current place (D4, D10). (same file, "records no location" and "a place the world no longer has")
- [x] The latest page's place, exits, locks, travel and camera behave as before. The present Location tab tests pass unchanged. (`GamePanels.localMap.test.tsx` passes with the same cases; only its jsdom setup moved to `src/test/measuredFlow.ts`)
- [x] The panel render guard shows no higher count. The gate evaluation guard shows one evaluation for a past page. (`GameViewer.panelRenders.test.tsx` passes with no edit; `gateMemo.readers.test.tsx`, past page, now with the ambience reader)
- [x] A changelog fragment covers the past page's place and its Location tab. It folds into the effort's entry when that entry is still unreleased. (`docs-internal/changelog.d/viewed-gates-04.md`, own fragment under **In Game**: the format cannot grow ticket 01's entry)
- [x] A location's lock line that names something by a placeholder shows the resolved name on the latest page and on a past page (D11). (same new file, placeholder cases: tab and Local Map on pages 1 and 2, and the full map)
- [x] An ambience that a script set plays on the pages of its own turn and place only. A past page in another place does not play the current place's override. The world's music does not change on a past page (D7). (same new file, "a script-set ambience on a past page")

For you: stand in a place with an Enabled gate, take a turn, leave, and make the gate fail. Page back. The backdrop, the sound and the Location tab all show the old place.

## Landed

Two review agents (Standards, Spec) ran on the branch. Their findings are folded in. No save or world shape changes.

A gate lock line now resolves its chips on every page, the latest one included. Before, it showed a placeholder's raw code.

New test file `viewedGates.places.test.tsx`: stamped green by `time_test.py --kind component --amount 2` at 12 tests, 1,173 ms. Later cases brought it to 16.

**Not verified**
- The running app: no frame or live DOM read. The evidence is the mounted view tests.
- A lock line that names a character, or their trait, through a pin that belongs to that character. The line resolves with the world's pins, so it can differ from the Traits tab. Nobody reproduced it.

**For you**
- For you: stand in a place with an Enabled gate, take a turn, leave, and make the gate fail. Page back. The backdrop, the sound and the Location tab all show the old place.
