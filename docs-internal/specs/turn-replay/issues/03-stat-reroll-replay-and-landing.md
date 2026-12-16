# 03: Stat Re-roll Replay and Landing

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk, concurrency: landed runs wait on renders and read live state mid-run, and the stat re-roll's Running Turn must stay right across a Stop.

**What to build:** the whole stat re-roll runs in the Turn Replay module, and the view's stat re-roll becomes one call. The module lays the pre-turn state, runs the land replay, calls the Turn Landing in its stat re-roll mode once, and re-lands the live list.

The land replay runs the start scripts on a fresh game's first page, the before box, then each On Call write, each through the Script Landing (Q2). It leaves the During AI Output writes to the Turn Landing (ADR-0019). The module owns the stat re-roll's changes to the Turn Landing port (Q12): the Inventory pass base, the stat request's reads, the stored-turn patch, the clock, the snapshot and the two memory-note joins. The view gives the base Turn Landing port and plain callbacks. A stat re-roll starts a `reroll` Running Turn through the port and fills its script reads (Q4). The port gives the live code state after each wait. Players see no change.

- [ ] The view's stat re-roll is one call into the module; its replay, port changes and landing code are gone from the view.
- [ ] The view's land-mode replay and the frame helpers it alone used are deleted.
- [ ] A module test reads the land run order from the port calls: start scripts on page one of a fresh game, before box, each On Call write, then the Turn Landing.
- [ ] A module test shows the Turn Landing runs once, after the replay.
- [ ] A module test shows the stat request reads the state ahead of the output writes, under the turn's Options.
- [ ] A stat re-roll starts a `reroll` Running Turn, and the stat re-roll writes no turn-scoped ref.
- [ ] All 15 `GameViewer.reroll*` files pass unchanged, `rerollParity` included.
