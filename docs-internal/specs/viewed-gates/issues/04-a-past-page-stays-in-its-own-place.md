# 04: A Past Page Stays in Its Own Place

Status: ready-for-agent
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

- [ ] A past page in a place that is off now shows that place in the backdrop, the Sheltered flag, the weather mask, the ambient sound and the Location tab. One case checks all five, with a control where the place is still on.
- [ ] The Location tab of a past page shows a place as open that was open then and is locked now, and the reverse. The Local Map and the list agree.
- [ ] A lock line on a past page gives that turn's reason, with resolved names.
- [ ] An exit to a place that was off at that turn is absent on that page, and an exit to a place that is off now but was on then is listed.
- [ ] Travel stays off on a past page, from the map and from the list.
- [ ] The Local Map of a past page shows no characters.
- [ ] A turn with no recorded location, and a turn whose place the world no longer has, show the current place (D4, D10).
- [ ] The latest page's place, exits, locks, travel and camera behave as before. The present Location tab tests pass unchanged.
- [ ] The panel render guard shows no higher count. The gate evaluation guard shows one evaluation for a past page.
- [ ] A changelog fragment covers the past page's place and its Location tab. It folds into the effort's entry when that entry is still unreleased.

For you: stand in a place with an Enabled gate, take a turn, leave, and make the gate fail. Page back. The backdrop, the sound and the Location tab all show the old place.
