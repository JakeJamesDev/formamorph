# 04: Move The Runs Between Turns And The Nesting

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: concurrency. Nested runs are partly detached and partly awaited, and a commit fires more runs. A timing change passes the gates unseen.

## What to build

Switch scripts, item scripts and Effect ticks run and land inside the Script Landing, with their nested runs. The game plays exactly as before.

- Between turns is the third mode: only what the run changed lands on the state play reached meanwhile.
- Each commit is split from its firing. The port commits Item Instances and trait state; the module fires the switch scripts and item events that follow (spec, "Nesting").
- The module owns the depth cap. A run that is detached today stays detached; a run that is awaited today stays awaited.
- The held writes of a run outside a turn (weather, memory, pins) land on the latest turn through the port.
- The five callers outside a script run use the mode: the two inventory panel actions, the Traits tab toggle, the Inventory pass, and the persona or Body change.
- The view's forward references for these calls go away.
- From ticket 02's landing: the stat-event log lines and the callouts run once in the module and once in the view's switch branch. This ticket removes the view's copy with the switch landing. This ticket also adds the wait between Effect ticks to the effects port (Q22).
- From ticket 03 (Q26): the replay set-up still writes its values into the view's refs so that Effect ticks, item events, switch runs and the Tool-script source read as today. Those runs take the values as fields of their read here, and the ref writes go. Ticket 03's Landed section lists each ref and its readers.

## Acceptance criteria

- [x] Switch, item and Effect runs land through the module; the game view holds no land helper and no forward reference for them. One ref stays, named under Landed.
- [x] An interface test follows one item event through its nested runs to the depth cap: past the cap the write lands and no run fires. `scriptLandingBetweenTurns.test.ts`, "follows an item event through its nested runs to the depth cap".
- [x] An interface test shows a switch run lands only what it changed onto state that moved while it ran. Same file, "lands only what the run changed onto state that moved while it ran".
- [x] An interface test shows the wait for landed writes falls between two Effect ticks; removing it fails the test. Same file, "waits for the landed writes between two ticks"; the wait removed turns it red.
- [x] The Landed section lists each of the five outside callers with the test that proves it. Six, with the Option change.
- [x] For each run the Landed section says detached or awaited, before and after; none changed.
- [x] The existing between-turn, item and Effect tests pass unedited. 27 mounted game-view files and the turn pipeline's tests: 49 files, 933 tests, green and unedited.
- [x] World and save `.json` shape unchanged. No type in either changed.
- [x] No changelog fragment: nothing a player can see changed.

For you: between turns, toggle a trait that has a switch script, use an item with a When Used script that gives another item, and check the log, the bars and the inventory read as before.

## Landed

**The mode:** `src/lib/turnPipeline/scriptLandingBetweenTurns.ts` holds the switch runs (`fireSwitchRuns`), the item runs (`runItemEventRuns`, with the depth count), the Effect ticks (`runEffectTickRuns`, with the wait between ticks), the switch landing (`landBetweenTurnsRun`), the three land helpers (`landInventoryWrites`, `landEffectWrites`, `settleBodyWrites`) and the follow-ups of a commit. The view's port commits Item Instances (`commitItemInstances`), a trait and item settle (`commitGatedTraits`) and trait state; each hands back what it settled, and the module fires the runs that follow. The stat-event log lines and callouts run once, in `landStatEvents`, for both landings (ticket 02's duplicate). `ScriptLandingMode` gains `betweenTurns`, and `SCRIPT_MODE_STEPS` names its three differences: it lands only what the run changed (`landsWhole` off), reads no action (`readsAction` off) and lands its held writes on the latest turn (`writesLatestTurn`).

**The depth cap:** the module counts the levels across commits (`runItemEventRuns`, `depth + 1` for a commit's unequips); the cap value and its check stay in the executor's `runItemScripts`, whose tests stay (spec, "Testing Decisions"). Past the cap the executor logs the skipped event and the module lands nothing more.

**The live landing's helpers:** `ScriptLandingPort` keeps `landInventory`, `landEffects` and `settleBodies` as port keys, so ticket 02's landing tests stay unedited; the view maps each to the module's helper over the latest port.

**Ports:** `SwitchRunPort` (this render's, built beside the old `fireSwitchScripts`) and `BetweenTurnsPort` (it plus the commits, built after them). Each call site reaches the render it reached before: a call through one of the old refs reads the latest render's port; a call through a render's callback reads that render's.

**Forward references (Q30):** `landScriptInventoryRef`, `landEffectWritesRef`, `settleLiveRef` and `runItemEventsRef` are gone. One ref stays, `betweenTurnsPortRef`: the cycle prepareStatCode → land helpers → commits → switch runs → prepareStatCode needs one late binding, since a hook's dependency list cannot name a later value. It is read exactly where the four were read.

**The replay's refs (Q26, Q30):** every `setReplayFrame` ref write stays. The Tool-script source builds its state through `prepareTurnStartCode` → `prepareStatCode`, and its read stays as today (Q30, point 4). It reads `scriptLocationRef`, `scriptSceneRef`, `scriptBookRef`, `turnMemoriesRef`, `turnMetRef` and `effectTimeRef`, beside the readers ticket 03 lists. `turnReadRef` is read by the in-turn Tool call's snapshot (Settings Try It swaps in the between-turns read), the replay's Stop check and the Turn Landing's `patchTurnRead`.

**Read from source, not run:** `switchRunPort` lists `currentTurnRead` as a dependency, which the old `fireSwitchScripts` left out. `currentTurnRead` is stable for the view's life (its only dependency has none), so the read is the same. The frame is written as before, so tickets 07 and 08 build on it unchanged.

**The outside callers, each through the mode:**

| Caller | View line | Test |
|---|---|---|
| Inventory panel, a commit with its own events | `inventorySettle.commit` → `runPanelCommit` | "runs the panel's own events" (module); `GameViewer.actionList.test.tsx`, "undoes a use: the instance, the item effect and the script's write all return" |
| Inventory panel, a commit whose settle unequips | same call | "runs the automatic unequips its settle found, as nested events" (module) |
| Traits tab toggle | `toggleTrait` → `runCommittedEvents`, `fireSwitchScripts` | `GameViewer.switchScript.test.tsx`, "runs on the player's switch-on and switch-off, and the write lands at once" |
| Inventory pass | `landInventoryPass` → `fireSwitchScripts` | `GameViewer.inventoryPass.test.tsx` reaches the call; no existing test has a pass that switches a trait, so the switch run itself is proved by the module's switch tests |
| Persona or Body change | `settlePersonaTraits` → `runCommittedEvents`, `fireSwitchScripts` | `GameViewer.personaSwitchScript.test.tsx`, "reads the new persona, its name and its stats" |
| World Option change (sixth) | `changeWorldOption` → `runCommittedEvents`, `fireSwitchScripts` | `GameViewer.switchScript.test.tsx`, "reads rule for a gate an Option change opens" |

The per-turn settle (`commitTurnSettle` → `runTurnSettleRuns`) and the Turn Landing's `runEffectTicks` and `runItemEvents` keys reach the module too; the keys stay until ticket 05.

**Detached or awaited, before → after (none changed):**

| Run | Before | After |
|---|---|---|
| Switch runs an Item Instance commit fires | detached | detached |
| Item events after a land helper's commit (inventory, Effect writes) | detached | detached |
| The Body settle's item events and switch runs | detached | detached |
| Nested item events inside an item run or an Effect tick | awaited | awaited |
| Effect ticks, with the wait between two | awaited, in order | awaited, in order |
| The per-turn settle's switch runs, then its item events | awaited | awaited |
| A Traits tab, Option or persona change's item events and switch runs | tracked by the panel-run count | tracked by the panel-run count |
| A panel commit's item runs; its switch runs | tracked; detached | tracked; detached |
| The Inventory pass's switch runs | detached | detached |
| The Turn Landing's Effect ticks and item events | awaited | awaited |

**Tests:** `scriptLandingBetweenTurns.test.ts`, 7 tests, a recording port over the real sandbox. Module coverage from its own tests: 76.4 % statements, 62.8 % branches; the stop inputs other than the play signal, the persona `fromWorld` path, the switch runs a commit fires, the rewrite of a run's writes over Item Instances that moved meanwhile, and the error catches are left to the mounted tests. Seven guards were reinstated once each and turned their test red: the depth step, the switch landing's merge, the wait between ticks, the panel's own events, a commit's events, the play-signal stop, and a switch run's inventory landing.

**Not verified:** nothing unticked.

**For you:**
- Between turns, toggle a trait that has a switch script, use an item with a When Used script that gives another item, and check the log, the bars and the inventory read as before.
