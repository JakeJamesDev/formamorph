# 04: Move the GameplayContext Save and Load Suites to the Family

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a mechanical test move under a fixed contract (spec Q8 amendment), with the family's own tests as the example.

**What to build:** the contract step. The GameplayContext suites that call the context's save, autosave and load move to the family, and those calls leave GameplayContext (spec Q8, Q9). About 38 suites and 175 calls at the spec's commit.

- [ ] Each suite's cases run against the family over real stores and fake-indexeddb, and keep their assertions. The moved suites go in new family test files of their own, not in the files tickets 01 to 03 write.
- [x] GameplayContext no longer holds the save, autosave and load calls, the load notice display or the applied-load step. It keeps its providers, the restore-failure call, the log's end ref, and the game-state load and save calls the view uses.
- [x] The legacy load cases use the in-process flatten as the family's worker.
- [x] No other caller of the removed calls remains in the source or the tests.

## Landed

Reviewed with the standards and spec agents (diff over 100 lines); findings folded in.

**Not verified**
- Acceptance 1 for the autosave case "holds its own turn" ran red before the rebase: ticket 03 captures the record before the idle wait. Read its result after the rebase.
- `saveActions.supporterCopy`: the case "stamps a save written before the world's marker read answers" now opens the world in its own `act`, then saves. I did not prove the marker read is still unanswered at the save.
- `saveActions.gameView`: three identity checks (`saveGame`, `autosaveGame`, `loadGame`) left with the calls. The family's own identity is by construction (one build per game); no test asserts it.
- `saveActions.bundledSaves` and `saveActions.legacyAvatar` call 03's step functions by hand, as 03's versions did; they were moved from 03's landing.

**Moved suites and changes you should know about**
- 33 suites moved to `saveActions.<topic>.test.tsx`; the old files are deleted. They run through `SaveActionsHost` (`src/test/saveActionsHost.tsx`), which builds the family over the provider stack's stores. A load that names world values stages them through `loadGame(id, { locations, ... })`.
- Goldens: the family suite reads its own set under `expected/family/` and `written/family/` (11 files). Four differ from the shared goldens: `addedStat`, `envelope` and `resaved-current` gain the stat bounds bases (`baseMin`, `baseMax`, `baseRegen`) that 03's settle seeds on a loaded stat, so a resaved stat no longer keeps its exact bytes. `resaved-3.9.0` also drops gated Mara (the In-Play World leaves her out) and a stat max of 105 becomes 100. The other seven equal the shared ones and are copies the suite could share; I kept one set for the suite.
- Shared fixtures changed: the fixture world now holds the traits Steady (a Body row) and Restless (gated on Calm), the stored playthrough holds the same two, and four shared goldens (`expected/envelope`, `written/autosave`, `full`, `resaved-current`) carry the fuller trait copies. `saveCodec.test.ts` stays green on them.
- Dropped with the user's yes: the `withoutWorldValues` family case. `saveCodec.test.ts` covers the locations-only fixture.
- `traitRoundTrip`: the load now runs 03's settle, so the staged world holds what the saves name: named entities, ash, and a Sworn-gated trait for the cascade-off cases. Four live-stat expectations gain the base fields the settle seeds (`backfilled`); the snapshot expectation is unchanged.
- `itemInstances`: the world holds the Hand slot, a Body that carries it, the Lamp's slot rule, and the two Body traits the save names; the body case now holds those traits. Assertions are unchanged.
- `GameViewer.loadSteps`: 03's new suite used the old save call shape; it now saves with `{ overwriteId }`.

**For you**
- Nothing for a player to judge: tests and test helpers only.
