# 08: The Stat Re-roll Draft

Status: ready-for-human
Blocked by: 06, 07, 13
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency risk: one draft held across awaits, the outside-write queue, and Stop at every stage (Q5, Q10a, Q11).

**What to build:** the **Turn Replay** opens one draft for the whole stat re-roll. The Turn Landing in stat re-roll mode writes that draft. A Stop, a failure or an abandon drops it; its capture and put-back go (Q5, Q10). Writes from outside the draft queue until it commits or drops (Q11). The **Action List** re-land runs after the draft commits, outside it (ADR-0022). Its port composes the shared effect capabilities and holds only effects. Its mounted tests move to its entry (Q7).

Named change (Q10): during a stat re-roll the panels keep the state from before the re-roll until it commits.

Named change (Q26, user ruling): a run reads code state from the store, so it sees an earlier run's code writes from the same turn at once. This applies in the live turn and in the re-roll. Remove the render-time code read that ticket 05 kept. Remove the Turn Replay's render waits (`useLandedWrites`) and the re-roll-only render-held member that ticket 06 left (Q28). Also remove the live Turn Landing's last render wait before the Each Turn ticks, and its render-held entity read for an After the AI batch with no base (Q29). Fix the re-roll's After base so that it includes the output run's Effect settle, so the live turn and the re-roll still agree. If no other user of the hook remains, delete the hook. Switch the state source of every turn-flow reader that ticket 13 left on the render-held state (runs, prompts, scene, pins) to the snapshot, or to the draft during a re-roll (Q27). The tests that asserted the old order (rerollOptions, rerollPlaces, rerollSavedWrites) get new expected values, and a changelog line names the change.

Open question for the spec session first: do runs that start outside the replay during a re-roll read the draft or the committed store?

- [x] Tests show a Stop at each stage of a stat re-roll leaves the store equal to its state before the re-roll.
- [x] A test shows an abandon followed by `replace` leaves the store equal to the replaced state.
- [x] A test shows an outside write during the re-roll applies after commit and after drop.
- [x] A test shows the Action List re-lands after the commit, outside the draft.
- [x] The stat re-roll's capture and put-back field lists are gone.
- [x] The spec records the answer to the open question.

For you: Re-roll stats on a turn: the panels hold their old values until the re-roll lands, then update at once.

## Landed

**Not verified**
- No view test reaches a switch run that ends after a re-roll's drop. The pinned target that makes it land nothing has a unit test only.
- `StatRerollPort.land` still holds three reads: `liveCode` and `liveItems` read the draft or store, and `diaryNames` reads the render. Moving them off the port is a follow-up.

**Notes**
- The keystroke audit (Q31a) found no per-keystroke input bound to a slice the re-roll writes. Notes typing writes `playerNotes`, which the draft never writes. Memory, action, narration and item edits commit on Save.
- Q44 mechanism: the live and re-roll records carry `options`. Every run of the turn lands through `optionFollowingTarget` or `turnLandTarget`, whose `followOwnOptions` moves `options.over` with the turn's own Option writes, so runs keep reading the sent Options. A player's change breaks the match, and the store's value wins. The Turn Landing calls `readLatestOptions` before Each Turn (the settle and its switch runs follow) and switches back before the item scripts. Pins read the same Options as the sandbox, which drops the re-roll's separate `latestOptions` read.
- The view's switch runs land through the target pinned when they fire, so a run that ends after a re-roll's drop lands nothing.
- The re-roll's After the AI batch reads the scene where the turn ended, as the live batch reads the store once the move lands.
- `StatDeltas.show`, `add` and `hold` are gone; land steps write the slice and call `timeChips`.
- The draft's `state()` returns a frozen copy, so a run that holds it across an await keeps its values after the draft closes.
- Script tells land through the land target, so a Stop drops the re-roll's tells.
- A run's library cast reads the persona the render loaded it for, not a store persona that ran ahead.
- The After base leads with the settled code state, which now carries the run's own pin, lore and media writes.
- `useLandedWrites` stays for ticket 09. `beforeBoxShare` is unsaved and resets on load. The render-wait tests went with the waits.

**For you**
- Re-roll stats on a turn: the panels hold their old values until the re-roll lands, then update at once.
