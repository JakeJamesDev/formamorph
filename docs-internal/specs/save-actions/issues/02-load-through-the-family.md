# 02: Load Through the Family on All Four Paths

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: concurrency. The load order decides whether a running turn, a re-roll draft or a queued write lands into the loaded game (spec Q4 amendment, A1).

**What to build:** every load goes through the family's load with a save id and an optional target world id: the dev fixture, the cold load, the menu load and the cross-world load (spec, The load order steps 1 to 6; Q2, Q3, Q4, Q6, Q10, Q12). A failed load leaves the current game, its world and its Save box exactly as they were. The steps after the load stay as today's counter effects until ticket 03. GameplayContext keeps its load call for its own suites; it shares the extracted read and decode with the family, and ticket 04 removes it.

- [ ] The four callers pass only a save id and, for the menu, a target world id. The load reads every world value itself.
- [ ] The load reads and decodes before it changes anything. A failed load (a missing record, a decode failure, a failed cross-world world read, a throw while building the loaded state) leaves the Playthrough Store, run control, the opening session, the pass queue, the open world and the Save box name as they were, and swaps no world.
- [ ] On success, with no wait between them: build the loaded state, replace the store, end the old play, swap the world when the target differs, then write the Save box name, the log line and the notices, and bump the save-load counter.
- [ ] Ending the old play contains every reset any path makes today (spec, Ending the old play), and every path runs it. One table-driven test shows the four paths end the same handles.
- [ ] A load during a stat re-roll with an open draft, a queued outside write and a queued land step leaves none of them in the loaded state, the kept slices included.
- [ ] A load mid-turn lands nothing of that turn into the loaded state.
- [ ] A cross-world load decodes with every entity placed and the target world's stat groups and owner traits (Q12), and swaps the world only after the decode succeeds.
- [ ] A load whose game unmounts during the read or the decode changes nothing and swaps no world.
- [ ] The opening session and the opening ids live in run control (Q10); the redraw and the seed read them there.
- [ ] The port holds the effects the spec lists, the stat delta clear included. The Game Actions provider terminates the legacy-save worker on unmount.
- [ ] The test gameplay helper's load member forwards to the family and drops the world arguments; the 13 GameViewer suites that call it keep their steps and assertions.
- [ ] The dev fixture boot seeds its record and calls the family's load. Frames of one fixture route before and after: `.scratch/frames/fixture-before.png`, `.scratch/frames/fixture-after.png`, dark theme, 1440 wide.
- [ ] A changelog fragment: one 👤 Fixed entry for the failed load and the cross-world load.

For you: load a save from another installed world and check the cast, the stats and the traits match that world.
