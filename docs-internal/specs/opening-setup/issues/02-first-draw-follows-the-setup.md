# 02: The First Draw Follows the Setup

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec fixes the order of the start and the rule per owner, and the stored recordings and the gated setups check the result.

**What to build:** a new game draws only Openings that fit the player's setup. Page one's text and the log match the Opening that was drawn. The Test Bench's Opening Pool follows the same rule (Q1, Q3, Q4, D1; spec, The start under a row and Judging a row). Placement stays at 8 AM until ticket 04. Regenerate stays as it is until ticket 03.

- [x] The New Game Actions family has one internal builder, the start under a row. It gives the fold, the places, the opening pins, the resolved text and the log lines, all from one row's state. The start uses it for each row it judges and for the drawn row. (Verified: code: `startsUnder`; `build()` uses it for each judged row and the drawn row.)
- [x] A row joins the pool when its owner passes the spec's table under the start of that row. Unmounted cases cover an entity, a location, a persona and an added library character that the setup turns on, and the same four turned off. The persona's Self Openings draw both ways. (Verified: `newGameActions.test.ts`, on/off table (entity, location, persona, library character); gated table `personaSelfOpening`.)
- [x] A night-only owner with a Night Opening draws in a morning world. A morning-only owner with a Night Opening does not. An owner whose gate reads its own Opening draws. (Verified: `newGameActions.test.ts`, own Time and own Drawn Opening cases; gated table.)
- [x] The pool's order stays: Self Openings, then added characters, then the rest, each over the rows that passed. The rule for a world with no authored Opening reads the authored world. When every row fails, the game starts on the default Opening with no Drawn Opening. (Verified: `newGameActions.test.ts`, pool and all-rows-fail cases; `openings.test.ts` unchanged and green in the gates.)
- [x] A trait that the row turns on is in the log, and one that it turns off is not. The pinned Wildcard in the opening text has the value that later pages have. (Verified: `newGameActions.test.ts`, trait log and pin text cases.)
- [x] The starting location is still picked first, under the world's defaults (D1). A night-only starting location in a morning world is never picked, and a world whose only starting location is off still starts there. Both have a case. (Verified: `newGameActions.test.ts`, night-only start and only-off start cases.)
- [x] Rows with the same hour, Weather and Drawn Opening reading share one fold. The Landed section gives the time of a whole start on Emberwatch before and after. (Verified: code: `startsByRead` cache key; times below.)
- [x] The build still writes nothing until the state is whole, and a throw changes nothing. Items keep one id across folds. (Verified: `newGameActions.test.ts`, fault case (now a night Opening) and item id case.)
- [x] The Test Bench's Opening Pool uses the same pool and the same judgment, under its persona and World Option values. Each row's text reads the state that row leaves. (Verified: `testBench/opening.newGame.test.ts` (row text and pins); `opening.test.ts`.)
- [x] One test compares the bench's pool with the rows a new game can draw, for each world in the setup table that needs no library, one Start per Unique entity and no wandering start. Ticket 06 adds the hour. (Verified: `testBench/opening.newGame.test.ts`, pool parity.)
- [x] Recordings of setups with no gate do not change. Each changed recording and each changed row of the gated table is listed in the Landed section with its ruling. (Verified: recordings diffed by hand against Q1, Q3 and Q4; list below.)
- [x] Docs in this ticket: the World Editor Openings page (who draws, the owner's Enabled gate, the night-only starting location); the Entities page's section on how a game opens; the Test Bench page's Opening section; ADR-0026, with a dated note at its paragraph on naming the fold. One changelog fragment. (Verified: the four pages, the ADR's two dated notes and the fragment are in the commit.)

Ticket 01 can run at the same time. Both change the stored new-game recordings. The one that lands second records again after its rebase, and checks that each difference belongs to its own rulings.

For you: in a world with a gated character who has an Opening, turn the character on in the setup and start a few games. Their Opening comes up.

## Landed

A new game judges each Opening under the start that its row produces. The Test Bench uses the same judgment.

**Rulings added during the build** (spec session):

- The log lists the traits that are on at the end of the fold, in authored order.
- A starting location that is off fails its own rows. Placement keeps its exemption.
- An item's trait line replaces "Applied trait" for that trait. It stays only when it matches the end state.

**Changed recordings:**

| Recording | Change | Ruling |
|---|---|---|
| `openingOwnerEnabledRows@0` | draw `sleeper/s1` to `ringer/r1` | Q1 |
| `openingOwnerEnabledRows@0.5` | draw `bram/b1` to `warden/h1` | Q1 |
| `chosenLocationOwnOpening@0`, `@0.5`, `@0.99` | default Opening to `loft/l1` | Q1 |
| `personaSelfOpening@0`, `@0.5`, `@0.99` | draw `bram/b1` to `actor/s1` | Q1 |
| `openingTurnsTraitOn@0` | log gains `soaked`; pinned text plain to gold | Q4, Q3 |
| `openingTurnsTraitOn@0.5` | log gains `nocturnal`; narration gold to black | Q4, Q3 |
| `openingTurnsTraitOn@0.99` | log gains `marked`; pinned text black to gold | Q4, Q3 |
| `openingTurnsPickedTraitOff@0` | log loses `dry`; pinned text gold to plain | Q4, Q3 |

**Changed tests:** a new game now logs a stat-gated trait as "Applied trait", so `GameViewer.turnSettle.test.tsx` expects that line (Q4). The source scan in `useResolvedWorld.playerName.test.tsx` follows the new call shape.

**Changed gated-table rows** (Q1): `openingOwnerEnabledRows` holds `ringer/r1`, `warden/h1`, `bram/b1`. `chosenLocationOwnOpening` holds `loft/l1`. `personaSelfOpening` holds `actor/s1`.

**Time of a whole start on Emberwatch** (median of 25): 10.6 ms before, 7.3 ms after.

**Review:** two reviewer agents read the diff (standards and spec). One finding did not reproduce: the start does not read Schedule rows from location lists, so placement is unchanged. The item-line ruling came after the review. Its two tests fail without the change.

**Not verified:**

- No browser check. No component changed.
- The item-line change had no reviewer.
- An item that switches a trait off at the start has no case. A grant only switches traits on at that point.

**For you:** in a world with a gated character who has an Opening, turn the character on in the setup and start a few games. Their Opening comes up.
