# 08: Clock and Panel Actions

Status: ready-for-human
Blocked by: 06
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a body move into the module pattern 03 set; no listed risk.

**What to build:** the clock and panel family's bodies move into their module: the clock set and Wait, trait toggles, world options, persona change, the location offer's Go and Dismiss, and the Action List tray's undo and hide (spec, Game Actions; Q14, Q23).

- [x] Each action in the family reads the stores when it runs; a write between binding and calling is seen. (`clockPanelActions.test.ts`: clock, options, vault unlock after binding)
- [x] Each action has an unmounted test with real stores, a recording port and a test play context (seam 2). (26 tests; the runner is real over its fake port)
- [ ] The render guard stays green.

For you: Nothing a player sees changes; toggle a trait, set the clock and undo a tray entry.

## Landed

Review: both agents ran against Base (Opus). Folded in: the pre-move reads in Go (the spec review caught a hide read after the move; a test now guards it), a rename, two duplicate comments, and a stronger follower test. Kept: the `PlayInputs` fields flattened beside `PlayContext` in `playReads`, since the spec session ruled it.

**Not verified**
- The render guard and the mounted GameViewer suites ran at prepare only, not by hand.
- The turn flow's `changeLocation` now reads the latest play inputs, not the render that sent the turn. No test pins a change of persona or session mid-turn.

**For you**
- Nothing a player sees changes; toggle a trait, set the clock and undo a tray entry.
- Go on the location offer: with a follower offered, confirm the follower comes along.
