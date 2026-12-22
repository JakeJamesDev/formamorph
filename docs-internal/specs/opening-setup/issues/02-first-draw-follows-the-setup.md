# 02: The First Draw Follows the Setup

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec fixes the order of the start and the rule per owner, and the stored recordings and the gated setups check the result.

**What to build:** a new game draws only Openings that fit the player's setup. Page one's text and the log match the Opening that was drawn. The Test Bench's Opening Pool follows the same rule (Q1, Q3, Q4, D1; spec, The start under a row and Judging a row). Placement stays at 8 AM until ticket 04. Regenerate stays as it is until ticket 03.

- [ ] The New Game Actions family has one internal builder, the start under a row. It gives the fold, the places, the opening pins, the resolved text and the log lines, all from one row's state. The start uses it for each row it judges and for the drawn row.
- [ ] A row joins the pool when its owner passes the spec's table under the start of that row. Unmounted cases cover an entity, a location, a persona and an added library character that the setup turns on, and the same four turned off. The persona's Self Openings draw both ways.
- [ ] A night-only owner with a Night Opening draws in a morning world. A morning-only owner with a Night Opening does not. An owner whose gate reads its own Opening draws.
- [ ] The pool's order stays: Self Openings, then added characters, then the rest, each over the rows that passed. The rule for a world with no authored Opening reads the authored world. When every row fails, the game starts on the default Opening with no Drawn Opening.
- [ ] A trait that the row turns on is in the log, and one that it turns off is not. The pinned Wildcard in the opening text has the value that later pages have.
- [ ] The starting location is still picked first, under the world's defaults (D1). A night-only starting location in a morning world is never picked, and a world whose only starting location is off still starts there. Both have a case.
- [ ] Rows with the same hour, Weather and Drawn Opening reading share one fold. The Landed section gives the time of a whole start on Emberwatch before and after.
- [ ] The build still writes nothing until the state is whole, and a throw changes nothing. Items keep one id across folds.
- [ ] The Test Bench's Opening Pool uses the same pool and the same judgment, under its persona and World Option values. Each row's text reads the state that row leaves.
- [ ] One test compares the bench's pool with the rows a new game can draw, for each world in the setup table that needs no library, one Start per Unique entity and no wandering start. Ticket 06 adds the hour.
- [ ] Recordings of setups with no gate do not change. Each changed recording and each changed row of the gated table is listed in the Landed section with its ruling.
- [ ] Docs in this ticket: the World Editor Openings page (who draws, the owner's Enabled gate, the night-only starting location); the Entities page's section on how a game opens; the Test Bench page's Opening section; ADR-0026, with a dated note at its paragraph on naming the fold. One changelog fragment.

Ticket 01 can run at the same time. Both change the stored new-game recordings. The one that lands second records again after its rebase, and checks that each difference belongs to its own rulings.

For you: in a world with a gated character who has an Opening, turn the character on in the setup and start a few games. Their Opening comes up.
