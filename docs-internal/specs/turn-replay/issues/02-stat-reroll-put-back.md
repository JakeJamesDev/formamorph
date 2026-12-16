# 02: Stat Re-roll Put-Back

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk, concurrency: a Stop lands while script runs are in flight, and the put-back order decides what the player sees after it.

**What to build:** the stat re-roll's capture, put-back and Stop handle live in the Turn Replay module (Q6). At the start of a stat re-roll the module reads the live playthrough through the port and keeps the capture. On Stop or failure it puts it back through port setters. The Stop button calls the module's abandon and restore. The view still runs the replay and the landing until 03.

The handle gives the stop signal and the player's changes to the runs that start during the re-roll. It takes the memory rows that change during the re-roll, so that the put-back covers them. The check that no captured field is missed stays. Players see no change.

- [x] The stat re-roll's capture and put-back are in the module; the view's copies are gone. `statReroll` in `turnReplay.ts`; the view's `captureTurn` and `restoreTurn` are deleted.
- [x] The Stop button, the runs between turns and the memory-row writes use the module's handle. `rerollRef` holds `StatRerollHandle` through the port's `current`/`hold`; `landMemoryWrites` calls `takeRows`.
- [x] A module test stops the re-roll at each stage and shows every captured field goes back through the port. `turnReplay.statReroll.test.ts` › `statReroll Stop` (5 stages); dropping one put-back step turns 6 tests red.
- [x] A module test shows a memory row changed during the re-roll goes back on Stop. `statReroll memory rows`; an empty `takeRows` turns it red.
- [x] A module test shows a failed request puts the turn back. `statReroll failure` (returns false, throws); no put-back on failure turns both red.
- [x] Adding a field to the capture without a put-back still fails the typecheck. Added `extra` to `captureTurn`: TS1360 at the `missed satisfies` line.
- [x] `GameViewer.rerollStop`, `rerollMemory`, `rerollSavedWrites` and the other `GameViewer.reroll*` files pass unchanged. 15 `reroll*` files plus the four choices files: 19 files, 174 tests green, no test file edited.

## Landed

**Not verified**
- None unticked.
- The put-back's order of memory rows before turn notes is kept from the view, but no module or mounted test fails when the two swap. I could not build a case where the order changes the result.

**For you**
- Nothing for a player to judge: players see no change.
