# 02: Stat Re-roll Put-Back

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk, concurrency: a Stop lands while script runs are in flight, and the put-back order decides what the player sees after it.

**What to build:** the stat re-roll's capture, put-back and Stop handle live in the Turn Replay module (Q6). At the start of a stat re-roll the module reads the live playthrough through the port and keeps the capture. On Stop or failure it puts it back through port setters. The Stop button calls the module's abandon and restore. The view still runs the replay and the landing until 03.

The handle gives the stop signal and the player's changes to the runs that start during the re-roll. It takes the memory rows that change during the re-roll, so that the put-back covers them. The check that no captured field is missed stays. Players see no change.

- [ ] The stat re-roll's capture and put-back are in the module; the view's copies are gone.
- [ ] The Stop button, the runs between turns and the memory-row writes use the module's handle.
- [ ] A module test stops the re-roll at each stage and shows every captured field goes back through the port.
- [ ] A module test shows a memory row changed during the re-roll goes back on Stop.
- [ ] A module test shows a failed request puts the turn back.
- [ ] Adding a field to the capture without a put-back still fails the typecheck.
- [ ] `GameViewer.rerollStop`, `rerollMemory`, `rerollSavedWrites` and the other `GameViewer.reroll*` files pass unchanged.
