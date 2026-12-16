# 05: The Re-land Goes Through the Runner

Status: ready-for-human
Status note: The stat re-roll's Running Turn work (running-turn spec) may still be landing; check its tickets before the first edit.
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency risk: the re-land runs inside a stat re-roll, waits on renders between steps, and stops on the re-roll's signal or unmount.

**What to build:** after a stat re-roll the **Action List Runner** lands the live list again through the same handlers the first land uses (Q5). The view's hand-kept copy of each kind's re-landing is gone. Players see no change.

The Runner lays the world from before the list, then lands each entry with the persona after it, and drops an unlanded entry with the log line. It waits for each landing's writes to render, and stops on the stop signal or when the view has left. The persona handler runs at once on a re-land, with no wait (Q9); the act-only extras never run on a re-land. Each kind keeps the re-land behavior in the spec's differences table. The two page reads (the stat re-roll's page without the list world, the choices re-roll's page without the live clock entries) move into the Runner. The Turn Replay's re-land callback becomes a call into the Runner; its interface does not change. A Stop during the re-land leaves the list unset, as today (ADR-0022).

- [x] The view's per-kind re-land code and its latest-render ref are gone; the re-land is the Runner's. `landEntryAgain`, `listRelandRef`, `relandLiveList`, `track` and `trackPanelRun` deleted; the Turn Replay calls `listRunner.reland`.
- [x] Module tests cover the re-land order, the persona after each entry, one log line per dropped entry, and a stop at the signal or when the view has left. `actionListRunner.test.ts` › a re-land after a stat re-roll (order, drop, three stops ×3 cases); stop guards mutation-killed.
- [x] A module test shows a list holding a library persona that is no longer live finishes re-landing. `actionListHandlers.test.ts` › finishes re-landing a library persona that is no longer live.
- [x] A module test shows act-only extras do not run on a re-land. `actionListRunner.test.ts` › never runs an act-only extra; persona re-land test checks no redo clear.
- [x] Module tests cover the two page reads. `actionListRunner.test.ts` › the page reads (3 cases).
- [x] The reroll list and stopped-turn list mounted tests pass, their protocol-only cases moved to the Runner's tests (Q7). 13/13 pass unchanged; none is protocol-only (Q21).
- [x] The Turn Replay tests pass unchanged. `src/lib/turnPipeline/turnReplay*` green, untouched.

## Landed

- Review: two Opus agents (standards, spec). Fold-ins: the drop log line again checks for a stop (a stop during the last repeat's runs after an unlanded repeat logged it; new test, mutation killed), an orphaned doc comment, comments on the two `as never` casts.
- Declined: splitting `takeSnapshot(persona?)` into two methods, and fixing the Runner's `S` to `ActionSnapshot` (both judgement calls; the port stays generic as in 01-04). The clock re-land returns `!left()`, which matches `landClockEdit`'s `!hasLeft()`.
- Q21: a re-land commits a stat only when it differs. Coverage of the Runner and handlers modules: 100% lines, 90.7% branches.

**Not verified**
- None.

**For you**
- In a game, make a few panel actions (a stat edit, a trait, travel), then Regenerate Stats: the actions land again and the tray keeps them, as before.
