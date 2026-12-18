# 15: Turn Landing

Status: ready-for-human
Blocked by: 09, 14
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: the landing hooks. The commit writes every slice a turn changes and starts the scene image job.

**What to build:** the turn's landing becomes module functions (spec, Game Actions; Q12, Q34, Q35). These are the Turn Landing builder, the turn commit, the before-AI step, the stat-code prepare and run, and the between-turns cleanup step. The commit starts the scene image job through ticket 09's module. The Action List Runner's port reads the stores and the play context.

- [x] The Turn Landing builder and the commit read no render value. (`turnLandingOver` reads the stores, the play context, the run-control holder and the port's settings getter; the turn's start state is the store snapshot the send takes, on `CommitTurn.start`)
- [x] The Action List Runner's port reads no render value. (`listLanding` is built in the family over the stores; `viewingPast` uses `viewedSnapshotOf`)
- [x] The scene image port's temporary context-values and standalone-pass members (ticket 09) are gone; the module calls ticket 11's read functions. (`sceneImageOver` takes `reads`; the two members left the port and its test)
- [x] After a turn, every slice holds the same state as before this ticket (parity suites). (35 mounted suites by hand, 271 tests: landing, lateLanding, eachTurnLanding, outputScripts, stagedOnCall, switchScript, actionList, inventoryPass, itemRedo, rerollParity, rerollStarvation, rerollStatGates, stoppedTurnList, turnEndTiming and others; the rest run at prepare)
- [x] Unmounted tests cover a commit, a stat-code run and the cleanup step over real stores (seam 2). (`turnLandingActions.test.ts`, 8 tests; five guards proved by putting their bug back)

For you: Play turns that move the clock, change stats and start a scene image; nothing a player sees changes.

## Landed

Module: `src/lib/gameActions/turnLandingActions.ts`, `turnLandingOver(deps)` (Q33), built once per mounted game. It holds the landing builder, the commit, the before-AI step, the stat-code prepare and run, the switch runs, the Inventory pass, the Script Landing and the Action List landing. The cleanup step is `cleanupBetweenTurns()`; the game view's effect stays its only caller. The unlanded list, the redo turn and the item-run generation moved to the run-control holder. The transport opens the During AI Output run itself and takes the family's stat-code prepare as `statCode` (ruling 3).

Port: effects only (callouts, chips, weather, prompts, reveal wait, restore failure), the settings getter and `mounted`, plus `armSnapshot` until ticket 16. `endTurn`/`discardTurn` moved into the family rather than onto the port: they read only the run-control holder and the stores.

Review: both agents ran (Opus). Folded in:
- The commit read the threshold stats, the sent stat gates, the cast, the places, the runtime items and the log stamp from the store at commit time, after the before box wrote. It now reads them from the store snapshot the send takes at its start (`CommitTurn.start`). Rebuilding that state from the running turn's own writes fell short: a move lands on the store outside them, and prepare's `GameViewer.rerollPlaces` caught it. A unit test feeds the player in the before box after the send started starving; putting the bug back fails it and `rerollPlaces` (Health 50, not 45; 495, not 490).
- Twins removed: `playedSideAt` in `starvation.ts` serves the landing and the Action List; `resolveOpeningText` in `libraryPlaceholders.ts` serves the hook and the module.
- Two orphaned doc comments fixed; the transport's dep renamed from `landing` to `statCode`.

Kept:
- `scriptOpening` calls `personaNameOf` itself: the play reads' resolvers do not expose the persona name, and widening them is ticket 16's call.
- A source-scan row in `personaReaders.test.ts` now points at the module, where the gated discovered list moved.
- Coverage of the module: 73% statements, 62% branches (before the last test). The Inventory pass, the switch runs and the Action List handlers run in their own modules' tests and the mounted suites.

**Not verified**
- Reads that moved from the send's start to call time (ruling 2; ticket 16's start-state criterion): the settings (scene image auto, image generation off, choices, card-turn flags), the trait holders and diary names, the authored slice (traits, inventory world, stat-code placeholders), the script places' story time and calendar, the opening resolution (its pins lack the pin blueprints), the scene tag pass's standalone input, the turn-start code's clock fallback, world effects and items, and the stat-code runs' log stamp. Each matches the send's start unless something outside the turn writes the store mid-turn.
- The other mounted suites run at prepare.

**For you**
- Play turns that move the clock, change stats and start a scene image; nothing a player sees changes.
