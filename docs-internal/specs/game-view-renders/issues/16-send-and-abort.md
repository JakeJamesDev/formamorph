# 16: Send and Abort

Status: ready-for-human
Blocked by: 15
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: concurrency and the landing hooks. The send drives the Turn Landing and the Action List Runner, and its snapshot and autosave steps must keep the saved bytes.

**What to build:** the send and abort bodies move into the turn actions module, over the reads, transport and landing of tickets 11, 14 and 15 (spec, Game Actions; Q12, Q16, Q25, Q34). The deferred turn snapshot, the committed-turn count, the autosave after a turn and the between-turns cleanup become steps of the action. The named-hides re-send is a direct call. The dev probe hook drives the bound send and reads the run-control holder.

- [x] Send and abort read the stores when they run and take run control from the run-control holder. (`turnActionsOver` in `src/lib/gameActions/turnActions.ts`; the last refs the view held for them, the tell turn, the user-turn flag, the opening action, the initial state and the new-playthrough flag, moved to the holder)
- [x] A send keeps the settings it started with for every build in its turn, as before ticket 11 (ticket 11 left the reads following a Settings change mid-turn). (each send builds its own reads and landing over its start values, `startTurn()`; unit tests change the endpoint, the history trim and auto scene images mid-turn, and each fails with its bug put back)
- [x] A send also keeps its start values for four transport reads that ticket 14 left at request time: the can't-fit landing's location, the scene-list cast, the streaming read-aloud gate, and the reveal mode (a Fade-in toggle mid-turn must not skip the drain wait). (`TurnStart` rides each request of the turn; unit tests toggle Fade-in and unload the voice mid-turn, and each fails with its bug put back; the location and cast are read from the start state, by inspection)
- [x] A send also keeps its start values for the landing reads that ticket 15 left at call time: the settings (scene image auto, image generation off, choices, card-turn flags), the trait holders and diary names, the authored slice, the script places' story time and calendar, the opening resolution, the scene tag pass's standalone input, the turn-start code's clock fallback, world effects and items, and the stat-code log stamp. (the send's landing takes the start state and frozen play inputs, `startTurn()`; a unit test turns auto scene images off mid-turn and fails with its bug put back; the parity record fails without the start state, on the log stamp; the rest by inspection, see Not verified)
- [x] After a turn, the snapshot holds the same state and the autosave the same bytes as before this ticket. (`GameViewer.turnSaveParity.test.tsx`, auto images on and off, against a record from the build before ticket 15; the page-one-stands path is unit-tested)
- [x] The probe hook no longer waits for a render to refresh a closure. (it calls the bound send; between actions it waits for the view to commit the settled turn, see below; `baselineTestHook.test.tsx`)
- [x] Unmounted tests cover the main path, Stop, and the snapshot parity (seam 2). (`turnActions.test.tsx`, 10 tests: the main path and its snapshot step, four start values, Stop with and without narration, Stop while the turn lands, page one standing after a failure; ten guards proved by putting their bug back)
- [x] ADR-0023's run-control line and the Action List Runner port line are updated.

For you: Play several turns with a Stop in the middle; nothing a player sees changes. Run a baseline probe smoke to confirm the probe hook.

## Landed

Module: `turnActionsOver(deps)` returns the send, the key press, the Send button and Stop (Q5). `startTurn()` takes the store snapshot, the play inputs, the settings, the reveal mode and the voice gate once, and builds the turn's own reads and landing over them (`withPort`, `frozenPlay` in `turnStart.ts`). A switch run fired mid-turn reads live values (Q1). The snapshot step, the committed-turn count and the autosave are one step (`snapshotTurn`), called by the commit after the opening flag and before the scene image, and by the finally when page one stands. The finally also calls the cleanup step (Q4). The named-hides re-send calls itself directly.

Port: the view's start settings, the snapshot and autosave calls, the stat-delta bars, read-aloud of the opening, script prompts, the weather report, the opening weather flag, the Tool script source, the hosted notices and `mounted`. The ADR names the three reads it still holds.

**Fixed**
- Script log lines of a turn read the send's clock again, as before ticket 15 (`turnLandingActions.ts`, the log default stamp).

Review: both agents ran (Opus). Folded in:
- The probe hook sent the next action before the view rendered the settled turn, so the pass queue never saw it settle and the batch probe's background passes waited for the script's end. `runScript` now waits for a commit with no turn running that holds the store's history. The hook is called after the pass queue's effect, so that effect has run. Its test fails with either bug put back.
- Stop while the turn lands had no test; it has one now (an After script's ask holds the landing).
- One page-snapshot helper serves the turn and Stop; a history-worded comment and two unused exports removed; the ADR names the reads the send's port still holds.

Kept:
- `armSnapshot` stays on the landing port for the re-roll (ticket 12).
- The cleanup step runs from the send's finally and the effect, both guarded (Q4).
- The Tool script source stays a port member, read with the view's live settings.
- Coverage of `turnActions.ts` from its unit tests: 73% statements, 54% branches. The opening, the hides and the list paths run in the mounted suites.
- The parity test normalizes ids, timestamps and the crawl text at snapshot time (ruled clock-driven). Remove it when the spec closes.

**Not verified**
- The landing's other start values (trait holders and diary names, authored slice, script places' clock, opening, tag-pass input, clock fallback, effects and items) have no test that changes them mid-turn; the parity record covers the log stamp.
- The other mounted suites run at prepare.

**For you**
- Play several turns with a Stop in the middle; nothing a player sees changes. Run a baseline probe smoke to confirm the probe hook.
