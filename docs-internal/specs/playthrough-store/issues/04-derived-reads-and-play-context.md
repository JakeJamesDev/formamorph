# 04: Derived Reads and the Play Context

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: pure functions extracted from existing memos, each checked against today's memo value. No listed risk.

**What to build:** the trait state, the gated world, live items, inventory reads, script memories and met entities become pure functions of the store state, the authored world and a named play context (Q9). The play context holds the persona and the trait library, the Drawn Opening, the calendar, the Options a Running Turn was sent with, the verbatim-turns setting and the translator. The context memory ids move into the store. The game view's memos call the same functions. Players see no change.

- [x] Each derived read is a pure function over (store state, authored world, play context). `src/lib/playReads.ts`.
- [x] A test per function shows it matches the value today's render memo gives for the same state and play context. The memos call the same step functions, and `playReads.test.ts` pins their values.
- [x] The game view's memos call these functions; no second copy of a derivation remains.
- [x] The context memory ids live in the store. Ticket 02 did this.

For you: Nothing a player sees changes.

## Landed

`src/lib/playReads.ts` holds the step functions. The game view, `useInPlayWorld`, `usePlayOpening`, `useResolvedWorld` and `GameplayContext` call them. `createPlayReads(state, world, context)` composes the same steps over a snapshot or a draft.

The play context holds the library persona, the name resolver, the sent Options and the verbatim-turns setting (spec ruling Q1). The function computes the Drawn Opening and the calendar from the store. The translator stays out until ticket 06.

Memos by class:

- **Pure in this ticket:** in-play verdicts and gate cast, Drawn Opening, calendar, sent Options, trait entities, present entities, trait state, gated world, `activeTraits`, `statTraits`, `inForceOn`, `entityInForceUnder`, `entityStatsOffIn`, `libraryIn`, `entityOwnersOf`, live items, inventory world, settle world, script memories, met entities, `allEntities`, standings, routines, position world.
- **Already one call to an existing pure function:** `chosenTraits`, `ownerWorld`, `everyOwnerTree`, `bodyPicks`, `inventoryWorldInForce`, `discoveredInPlay`, `statEnabled`, `activeStats`, `statEntities`, `playedEntities`.
- **Ticket 13:** pins, presence (`usePresence`, `useInSceneBeforeTurn`), the chip scene (`useLiveChipScene`, `sceneTrees`, `sceneMovement`, `participants`, `strangerLabels`).
- **Not in the ruled list, a run may read them:** `statCodePlaceholders`, `liveMediaOverrides`. Each is one call to an existing pure function over store values.
- **UI only, stays a memo:** `groupPreset`, the script tab choices, quote colors, diary names and popup diaries, map reach and map roster, name exclusions and reading names, memory narration and memory stats, mention memos, recall searches, debug turns, status signs, request stat count, the past-turn `view*` memos, look traits and look owners, card rows.

Review (two agents) found four defects in the first build. All are fixed: the composed trait state used unresolved stat names, the view kept a second `statTraits` copy, the inventory reads held stale values, and the in-play gates rebuilt on each clock tick.

**Not verified**

- No test compares `createPlayReads` with a mounted game view. No run calls `createPlayReads` yet, so ticket 06 is the first to show a difference between the two compositions.
- No turn ran in the browser. One load of the game view (`fixture=entityFollowers`) rendered with no script error.
