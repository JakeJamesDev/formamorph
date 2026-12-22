# 01: Record Today's Start

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: test work only, under a fixed list of setups (spec, Testing Decisions). The save fixture recordings are the example.

**What to build:** a mounted test records the state that today's new-game start leaves, for every setup in the spec's table, and compares each run with the stored recording. It is the parity net for every later ticket. No production code changes (spec, "Record first, then move").

- [x] The test render helper takes World Option values, the chosen location, library characters and avatar data. Its existing option names stay, and no existing suite changes. Verified: `renderGameViewer` options; `harborWorld` moved and is re-exported.
- [x] The recording holds the whole Playthrough Store, the Game View Store values the start sets, and the log. Verified: `NewGameRecording`; the log is the `logEntries` slice; the send is its own field.
- [x] It is taken after the start effect and before an Opening Narration is sent. A narration setup's recording holds no message and no waiting state. Verified: asserted in every case.
- [x] The table covers every row of the spec's list, including the Enabled-row, gated-location, Self Opening and weather-switched trait rows. Verified: 19 setups in `setups.ts`.
- [x] Each setup with more than one possible Opening is recorded under constant random values 0, 0.5 and 0.99. Verified: stored as `<setup>@<random>.json`.
- [x] Ids are renumbered by first appearance before the compare. Two runs in a different file order give the same recording. Verified: `recording.test.ts`; a shuffled run passed.
- [x] The setups, the renumbering and the compare do not depend on the mount, so ticket 04 can run the same table against the unmounted family. Verified: `src/test/newGameStart/` imports no view.
- [x] The two provider writes (the runtime character list and the late library persona stats) are named in the recorder, with how each compare treats them. Verified: comment on `CompareMode`; `recording.test.ts`.
- [x] The recording test's own duration is stated in the Landed section. Verified: below.

For you: nothing to judge in play; behavior stays the same.

## Landed

The mounted recording test ran 33 cases in 5.5 s (file run 10.5 s).
F1 shows in the recordings: a location, an owner or a Self Opening that only the setup turns on is not drawn.
`startingLocationOwnOpening` is an added setup, so that a location's own Opening is drawn at least once.

**Not verified**

- Nothing left unticked.

**For you**

- For you: nothing to judge in play; behavior stays the same.
