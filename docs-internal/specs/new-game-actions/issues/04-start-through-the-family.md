# 04: Start Through the Family

Status: ready-for-human
Blocked by: 02, 03
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: concurrency. The order of the reads, the one replace, the placeholder rolls and the render before a send decides what page one shows, and a recording port cannot prove the render wait (spec, The start order).

**What to build:** the **New Game Actions** family exists as the seventh Game Actions family, and a new game starts through it. The start builds the complete state first and replaces the Playthrough Store once (Q1, Q2, Q3; spec, The family and The start order). Players see no change. The page-one redraw and the cue stay in the game view until ticket 05.

- [x] The family is built once for the mounted game over the two stores, run control, the play context, a random source and an effects port. The Game Actions object and the family shape list include it. Diff read, typecheck.
- [x] The game view keeps one effect: it waits for the loaded world, runs once, and picks a cold load or a start. The start's setters, and the separate avatar write, are gone from the view. Diff read.
- [x] The start follows the spec's seven steps. The log lines, opening pins, opening text and placement gates come from the first fold. The mapped slices come from the second. Recordings match. Taking the log, the pins or the slices from the other fold turned them red.
- [x] The Landed section lists every store write that ran before the start, and shows that the replace loses none. A cold load that fails after an earlier game is on that list, with what the player sees before and after. Below.
- [x] Run control keeps the setup value and the first fold's ids in one handle, in place of the opening ids. A load clears it. The view's redraw reads its second settle through the family. Unmounted cases for the settle, the handle and the load.
- [x] A load still keeps the state before the opening turn only for a save of the same page one. `saveActions.test.ts`. Only the handle's name and value changed in the setup.
- [x] The random source reaches the Opening draw, the cast placement and the starting location, also with every starting location closed. Unmounted case with the global source answering the other way.
- [x] The start's pool is the one today's code builds, from the reads before any write (F1 stays). Recordings match. Dropping the location's Openings turned one red.
- [x] The unmounted family matches ticket 01's recordings for the whole table. 33 of 33.
- [x] Unmounted tests cover the spec's family cases for the start: one replace with no half-started state, leftover values emptied, a throw that leaves everything untouched, and both kinds of opening. `newGameActions.test.ts`, 52 tests. Each start guard in the spec's list went red with its bug back.
- [x] The mounted GameViewer suites pass with every step and assertion unchanged. All affected suites, 12,520 tests. One comment in the recording file changed. The Playwright start specs passed too: `opening-narration`, `open-chat` and one from `enter-world`.
- [x] A new ADR records the design and extends ADR-0023 and ADR-0025. The glossary's Game Actions entry and the Game Actions object's comment name seven families, and a New Game Actions entry is added. ADR-0026, `GLOSSARY.md`, `gameActions.ts`.
- [x] One internal changelog fragment covers the effort. `new-game-actions-04.md`.

For you: start one game with an Opening Action and one with an Opening Narration in a world you know. Page one, the log and the panels look as before.

## Landed

**Store writes that ran before the start**

A temporary probe compared the store with the empty playthrough as each of 54 mounted starts began. It was empty every time.

| Write | With the one replace |
|---|---|
| The Avatar data, from its own effect | The start writes it into the state it builds. |
| The follower book's runtime character ids | Empty before the start. The book adds picked characters after the replace, as before. |
| The library persona's stat backfill | Nothing before the start, since no persona is in the store yet. It runs after, as before. |
| The cleanup between turns | Runs in a later microtask, after the start. |
| A development fixture load | Runs later, after the start. |

**A cold load that fails after an earlier game**

The app keeps the last game's setup picks, and the Avatar effect wrote their look before the load.

- Before: the empty game's Avatar wore the earlier game's look.
- After: it shows its default look. The user accepted this. `GameViewer.failedColdLoad.test.tsx` covers it.
- A load that succeeds takes the Avatar data from the save, as before.

**Other notes**

- `settleStart` is on the family for the view's redraw only. Ticket 05 folds it into the redraw.
- The background pass session now ends at a start only. It used to end before a cold load too, when no pass could be running yet. A load that succeeds ends it itself.
- Two source scans, `personaReaders.test.ts` and `useResolvedWorld.playerName.test.tsx`, read the start's lines in the new module, as strictly as before.
- `applyResolvedStart` and the start share a new pure helper, `startValues`.
- The change-location call lost its "report no weather" option, which only the old start used.
- Skill Uses landed while this ticket was open. The start now makes the Playthrough Seed that they added to the old start effect.
- `src/test/newGameStart/` stays after the spec closes: the unmounted tests read it. Only the mounted recording test goes.

**Seen, not changed**

- `useResolvedWorld` returns a `resolveWith` that nothing reads.

**Not verified**

- How page one, the log and the panels look in a browser. The Playwright specs read text and requests, not looks.

**For you**

- Start one game with an Opening Action and one with an Opening Narration in a world you know. Page one, the log and the panels look as before.
