# 03: Stat Re-roll Replay and Landing

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk, concurrency: landed runs wait on renders and read live state mid-run, and the stat re-roll's Running Turn must stay right across a Stop.

**What to build:** the whole stat re-roll runs in the Turn Replay module, and the view's stat re-roll becomes one call. The module lays the pre-turn state, runs the land replay, calls the Turn Landing in its stat re-roll mode once, and re-lands the live list.

The land replay runs the start scripts on a fresh game's first page, the before box, then each On Call write, each through the Script Landing (Q2). It leaves the During AI Output writes to the Turn Landing (ADR-0019). The module owns the stat re-roll's changes to the Turn Landing port (Q12): the Inventory pass base, the stat request's reads, the stored-turn patch, the clock, the snapshot and the two memory-note joins. The view gives the base Turn Landing port and plain callbacks. A stat re-roll starts a `reroll` Running Turn through the port and fills its script reads (Q4). The port gives the live code state after each wait. Players see no change.

- [x] The view's stat re-roll is one call into the module; its replay, port changes and landing code are gone from the view. `handleRegenerateStats` awaits `statReroll` and nothing else; the view keeps lay, land and stat-request callbacks on the port.
- [x] The view's land-mode replay and the frame helpers it alone used are deleted. Gone: `replayToAfter`, `replayMarks`, `PreparedStatCode.executeReplay`, and `prepareTurnStartCode`'s reads and clock parameters.
- [x] A module test reads the land run order from the port calls: start scripts on page one of a fresh game, before box, each On Call write, then the Turn Landing. `lands the start scripts, the before box and each On Call write, then the Turn Landing once`, plus `lands no start scripts past page one`. Mutations caught: start run swapped for the before box, On Call order reversed.
- [x] A module test shows the Turn Landing runs once, after the replay. The same test counts one output landing and one After batch, with no run after the first landing call.
- [x] A module test shows the stat request reads the state ahead of the output writes, under the turn's Options. `asks for the stats over the state ahead of the output writes, under the Options the turn's runs left`. Mutations caught: the request asks over the landed base; the request reads the sent Options.
- [x] A stat re-roll starts a `reroll` Running Turn, and the stat re-roll writes no turn-scoped ref. `starts a reroll Running Turn whose reads the replay fills`. The port has no setter for a Running Turn field; met, the box share and the Effect time stay port setters (Q16).
- [x] All 15 `GameViewer.reroll*` files pass unchanged, `rerollParity` included. The 15 files and the 5 choices files: 179 tests green; the diff touches none of them.

## Landed

**Not verified**
- None unticked.
- An On Call run that throws fails the re-roll and puts the turn back, as the view's did. These runs are executed and landed apart, not through `runScriptRun`, so the throw is not caught. No test makes the real sandbox throw, so this path rests on reading the code.
- The two memory-note joins have a module test. The replayed During AI Output source (its assembly and its `landed` callback) is reached only by the mounted files, because the fake Script Landing never calls it.

**For you**
- Nothing for a player to judge: players see no change.
