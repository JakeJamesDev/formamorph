# 03: The Save Codec Over the Store

Status: ready-for-human
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Save-shape risk: the codec's field lists, the Listed Action projection and byte-equal saves (Q14, Q15, Q18).

**What to build:** a save reads the store whole and a load replaces it whole. The save snapshot's and the load's field lists become one list, and that list also builds the Listed Action projection (Q14). A Listed Action or sent action snapshot loaded from a save stays as loaded and is written back as it is (Q18). Autosave still fires when a completed turn's page snapshot is placed (Q15). Players see no change.

- [x] Save reads `snapshot()` and load goes through `replace()`; the hand-kept field lists in GameplayContext are gone. `prepareSave` and `saveCurrentGameState` read `store.snapshot()`; `applyLoaded` calls `store.replace(loadedStoreState(...))`; `loadGameState` writes `stateSlicesOf` minus `KEPT_ON_TURN_RESTORE` (test "a turn restore writes the snapshot back…", `GameplayContext.store.test.tsx`).
- [x] One field list builds the save and the Listed Action projection. `SNAPSHOT_FIELDS` in `saveCodec.ts` builds `buildStateSnapshot` (save and `takeActionSnapshot`) and `stateSlicesOf` (load); tests "a load sets the store whole" (`saveCodec.test.ts`).
- [x] Ticket 01's byte tests pass unchanged. `GameplayContext.saveFixtures.test.tsx` and its golden files are untouched apart from one added describe.
- [x] A test shows a loaded Listed Action snapshot is written back byte for byte. "a loaded Listed Action or sent action snapshot (Q18)", with a field no slice holds.
- [x] A test shows autosave fires once for a completed turn and not on other store writes. `GameViewer.autosave.test.tsx`: one write after a turn with a Before the AI run, none after a switch run between turns.

## Landed

Write-before-read audit (Q23), each `saveCurrentGameState` caller:

- Stop with kept narration (`GameViewer.tsx`, the stopped branch): writes `isGameStarted` and the Tool-call patch, then snapshots. The snapshot now sees both writes, so the re-patch and the override are gone. Test: "a turn stopped after an On Call Tool's reply" (`GameViewer.onCallItems.test.tsx`).
- `takeActionSnapshot` (list runner `act`): the snapshot comes before the handler writes; re-land awaits a render first. Two actions in one tick now snapshot after the first one's writes, where the render read the state before both.
- `restoreActionSnapshot`, `stateAtSend`, the page-1 regenerate baseline, `playerViewReach`: read before any write in their handler.
- The deferred page snapshot (`useDeferredSnapshot`): runs post-commit, so the store and the render agree.
- `turnReplayPort.liveState`: now reads the store. Its `pageState` and `priorHistory` still read the render, as do `regenerateState(gameStates…)` and `playerViewReach`'s chain. GameViewer has no store handle yet, and two memos key on `playerViewReach`'s identity. These are left for the slice-hook tickets (10, 11); the re-roll port reads are ticket 08's.

Notes for later tickets:

- Ticket 08: the Stop branch relies on its `setIsGameStarted` and history writes landing at once. Under an open stat re-roll draft they queue, and the snapshot would miss them.
- `replace()` drops an open draft (Q11). No draft exists before ticket 08, so a load behaves as before.
- The Q18 test's stored record is one a load and save already wrote: the load fit orders a snapshot's keys, so a hand-marked record is not a fixed point. The second save is compared to that stored record's text.
- The autosave test does not cover the Stop branch's page snapshot, which places a snapshot without a completed turn and writes no autosave today.
- A load that cannot read its state writes nothing. The old load's only throw (`liveValuesOf`) also came before any write, so nothing changes there.

**Not verified**

- (none)

**For you**

- Nothing a player sees changes.
