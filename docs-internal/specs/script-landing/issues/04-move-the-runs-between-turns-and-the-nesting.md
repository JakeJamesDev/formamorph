# 04: Move The Runs Between Turns And The Nesting

Status: ready-for-agent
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

- [ ] Switch, item and Effect runs land through the module; the game view holds no land helper and no forward reference for them.
- [ ] An interface test follows one item event through its nested runs to the depth cap: past the cap the write lands and no run fires.
- [ ] An interface test shows a switch run lands only what it changed onto state that moved while it ran.
- [ ] An interface test shows the wait for landed writes falls between two Effect ticks; removing it fails the test.
- [ ] The Landed section lists each of the five outside callers with the test that proves it.
- [ ] For each run the Landed section says detached or awaited, before and after; none changed.
- [ ] The existing between-turn, item and Effect tests pass unedited.
- [ ] World and save `.json` shape unchanged.
- [ ] No changelog fragment: nothing a player can see changed.

For you: between turns, toggle a trait that has a switch script, use an item with a When Used script that gives another item, and check the log, the bars and the inventory read as before.
