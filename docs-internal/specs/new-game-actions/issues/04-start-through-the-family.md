# 04: Start Through the Family

Status: ready-for-agent
Blocked by: 02, 03
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: concurrency. The order of the reads, the one replace, the placeholder rolls and the render before a send decides what page one shows, and a recording port cannot prove the render wait (spec, The start order).

**What to build:** the **New Game Actions** family exists as the seventh Game Actions family, and a new game starts through it. The start builds the complete state first and replaces the Playthrough Store once (Q1, Q2, Q3; spec, The family and The start order). Players see no change. The page-one redraw and the cue stay in the game view until ticket 05.

- [ ] The family is built once for the mounted game over the two stores, run control, the play context, a random source and an effects port. The Game Actions object and the family shape list include it.
- [ ] The game view keeps one effect: it waits for the loaded world, runs once, and picks a cold load or a start. The start's setters, and the separate avatar write, are gone from the view.
- [ ] The start follows the spec's seven steps. The log lines, opening pins, opening text and placement gates come from the first fold. The mapped slices come from the second.
- [ ] The Landed section lists every store write that ran before the start, and shows that the replace loses none. A cold load that fails after an earlier game is on that list, with what the player sees before and after.
- [ ] Run control keeps the setup value and the first fold's ids in one handle, in place of the opening ids. A load clears it. The view's redraw reads its second settle through the family.
- [ ] A load still keeps the state before the opening turn only for a save of the same page one.
- [ ] The random source reaches the Opening draw, the cast placement and the starting location, also with every starting location closed.
- [ ] The start's pool is the one today's code builds, from the reads before any write (F1 stays).
- [ ] The unmounted family matches ticket 01's recordings for the whole table.
- [ ] Unmounted tests cover the spec's family cases for the start: one replace with no half-started state, leftover values emptied, a throw that leaves everything untouched, and both kinds of opening.
- [ ] The mounted GameViewer suites pass with every step and assertion unchanged.
- [ ] A new ADR records the design and extends ADR-0023 and ADR-0025. The glossary's Game Actions entry and the Game Actions object's comment name seven families, and a New Game Actions entry is added.
- [ ] One internal changelog fragment covers the effort.

For you: start one game with an Opening Action and one with an Opening Narration in a world you know. Page one, the log and the panels look as before.
