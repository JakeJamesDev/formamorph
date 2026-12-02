# 02: Route The Stat Re-Roll Through The Turn Landing

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

The stat re-roll lands through the Turn Landing as its second mode, and a re-roll gives exactly the results it gives today. This is a prefactor: no player-visible change.

- The stat re-roll mode runs the same order as the live mode over the saved turn. The module names each step the mode skips: the code move, the early Go, the clock advance, the World Weather, discoveries, follower placement and the move offer clear (spec, Implementation Decisions).
- Every other difference between the two modes that exists today stays, as a named mode difference in the module with a one-line comment that cites its ruling (Q9 to Q16, Q18, Q21, Q23). Tickets 03 and 05 to 11 each remove one.
- Two Effect differences are among them: the re-roll works the Effect step out from copies the view reads and passes in, where the live mode takes it from the Turn Commit (Q21, ticket 11); and the re-roll has no first end time and no retime (Q23, ticket 07).
- The reset to pre-turn before the replay, the replay itself and the restore on Stop stay in the game view (spec, Implementation Decisions).
- The game view holds no second copy of the landing order after this ticket.

## Acceptance criteria

- [x] The stat re-roll's landing runs through the Turn Landing; its hand-kept copy of the order is gone from the game view. (`landTurn(statRerollInput(...))` in `handleRegenerateStats` (diff read).)
- [x] An interface test asserts the re-roll order and that each skipped step makes no port call. (`turnLanding.test.ts`, "landTurn — stat re-roll mode"; each step flag was flipped back and its test failed, bar the one in Landed.)
- [x] A parity test lands one commit in both modes and compares the port calls. Each remaining difference is asserted by name, so removing one in a later ticket fails this test until the assertion is updated. (`turnLanding.test.ts`, "parity of the two modes".)
- [x] The named mode differences in the module match the spec's fix list one to one: Q10, Q11, Q12 with Q23, Q13, Q14 with Q18, Q16, Q21. A difference found that the spec does not list goes to the spec session before the first edit past it. (`STAT_REROLL_STEPS`; Q9 and the bar reset (Q26) join the list by the spec session's ruling; Q27 makes the undo clear a permanent skip.)
- [x] The existing mounted tests of a stat re-roll's Effect step pass untouched. (`GameViewer.eachTurn.test.tsx`, 10 pass, no diff.)
- [x] No existing test expectation changed. Any that had to change is listed in the Landed section as a finding. (the test file diff only adds cases.)
- [x] World and save `.json` shape unchanged. (`src/types` has no diff.)
- [x] No changelog fragment: nothing a player can see changed. (none written.)

For you: re-roll the stats of a turn in a world with scripts and an Inventory pass, twice, and check the stat changes and bars behave as before.

## Landed

**Findings**

- For ticket 03 (Q9), read from source, not run: after a Stop past the stat patch, the re-roll keeps landing while the input is unlocked. If the player sends a new turn, the old re-roll then lands its settle, item scripts and snapshot into it. The re-roll never clears the new turn's before-box undo (Q27).
- The move offer clear skip cannot fail a test alone today: no code write merges in a re-roll (Q14), so nothing withdraws an offer. Ticket 09 merges those writes and makes the skip testable.
- A re-roll with nothing to ask now waits one microtask before its stat changes, because the request is a port call. The path with a request already waited there.
- Q13 in the module covers the cast. Its location half is view state in the replay.

**Not verified**

- Nothing in the live game was played: the feel of the bars is the For-you step.

**For you**

- Re-roll the stats of a turn in a world with scripts and an Inventory pass, twice, and check the stat changes and bars behave as before.
