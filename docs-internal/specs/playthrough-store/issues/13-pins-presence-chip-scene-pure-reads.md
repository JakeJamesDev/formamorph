# 13: Pins, Presence and the Chip Scene as Pure Reads

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Wide reach: pins sit inside the name resolver, and presence and the chip scene feed both the landings and many panels (Q25).

**What to build:** this ticket finishes Q9 for the reads that ticket 04 left (Q25). Pins, presence and the live chip scene become pure functions over the store state, the authored world and the play context. The panels call the same functions through hooks. The turn landing's inventory owners and the runs' pins, scene checks and script places read these functions. A landing over a draft then sees its own writes. Players see no change.

- [x] Pins, presence (in scene, participants, stranger labels) and the chip scene are pure functions over store state, the authored world and the play context. `playPins.ts` and `playScene.ts` hold the steps; `createPlayReads` composes them (`pinSet`, `pinsFor`, `resolvers`, `names`, `presence`, `inSceneBeforeTurn`, `strangerLabels`, `chipScene`, `sceneWrites`).
- [x] `statCodePlaceholders` and `liveMediaOverrides` either become pure functions in the same way, or the landing body shows that no run, landing or stat re-roll reads them. `statCodePlaceholders` is pure (`statCodePlaceholdersOf`). `liveMediaOverrides` stays a render memo: only the bgm and ambience audio reads it (Q-d).
- [x] Every reader that a landing, a run or the stat re-roll uses goes through those functions, not a render memo or a ref. In GameViewer they read `createPlayReads` over the render-held state (Q12 parity, per the spec session's ruling); ticket 08 swaps that source. Proven by the reader scan in `personaReaders.test.ts` and the GameViewer suite.
- [x] A test writes a draft that changes who is present and shows the scene and the pins read from that draft. `playReads.test.ts` "reads who is present, the scene and the pins from a draft that moves the player"; two mutations (pins ignore the stored location; the live moment pins a fixed location) turned it red.
- [x] The panels that show pins, presence or the scene render the same output as before. The panels' hooks call the same steps; the GameViewer, presence and stranger suites pass unchanged.

For you: Nothing a player sees changes.

## Landed

- `usePresence`, `useViewPins` and `useResolvedWorld` call the pure steps (`heldPinSet`, `heldUnder`, `pinResolversOf`, `playNamesOf`, `personaNameOf`, `presenceRuntimeOf`, `sceneTurnsOf`).
- `contextValues` builds from `sceneValues(scene, …)`; the turn flow passes the held reads' scene, and the prompt Preview, Try It and the help tools pass the step-memoized `sceneOnScreen`.
- A `sceneWrites` test covers a running turn's code writes, guarded by a mutation (ignore the turn's Code Pins).

**Not verified**

- No live play run in the preview. Parity rests on the unit and GameViewer suites and a line-by-line review.
- Still read from render memos, left for ticket 08's source swap: the Turn Replay port's `cast`, `currentLocation`, `positionWorldAt`, `discovered` and `metEntities`; the runs' authored slice (`authoredScriptData` traits, locations, connections); the inventory pass's `allEntities` and `strangerAliasesRef`; the live turn's prompt sites (ticket 06 owns the live Turn Landing).
- A before box's trait names resolve under the live pins, not the box's own, as before this ticket.

**For you**

- Nothing to check. No export shape changed.
