# 02: One Opening Mapping

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: one pure function replaces three lists with the same values, and the recordings check the result. No decision is open.

**What to build:** one shared mapping turns an opening fold into play state. The new-game start, the second settle and the turn-one read all use it, so the three lists cannot drift apart (Q4; spec, The shared mapping). The start stays in the game view for now.

- [x] A pure function beside the opening fold returns the slices the spec lists, and nothing else. `openingSlices`; its case in `openingState.test.ts`.
- [x] The start, the second settle and the turn-one read take those slices from it. None keeps its own list. Diff read.
- [x] One type-checked list names the slices, so a fold field with no slice fails typecheck or a test. `foldSlices` and `traitSlices`; typecheck.
- [x] The start's second record of the owned traits is shown to change nothing and goes, or it stays with the reason in the Landed section. A temporary throw never fired in the recordings.
- [x] The turn-one read keeps its own weather, met entities, sample location and persona. It gains the entity stat baseline. Diff read.
- [x] The recordings of ticket 01 match, unchanged. `GameViewer.newGameRecording.test.tsx`.
- [x] The turn-one read, Test Bench, Test Code and bundled-world suites pass, unchanged. Named files run; prepare runs all affected.

For you: nothing to judge in play; behavior stays the same.

## Landed

**Second record**

- The fold records owned traits over every owner's tree, present or not.
- A start's play reads predate its writes, so their owners are a subset of the fold's.
- A redraw's play reads hold the live persona and the start's added characters. Records that exist win.

**Exhaustiveness limit:** a new `OpeningFold` or `TraitRuntimeState` field fails typecheck. A new play value inside `state` or `itemEffects` does not.

**Not verified**

- Nothing.

**For you**

- Nothing to judge in play; behavior stays the same.
