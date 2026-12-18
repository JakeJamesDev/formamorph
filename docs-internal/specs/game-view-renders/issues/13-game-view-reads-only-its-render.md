# 13: Game View Reads Only Its Render

Status: ready-for-human
Blocked by: 07, 08, 09, 10, 12, 16
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: removing reads that the family tickets made dead; the guard checks the result.

**What to build:** the game view drops the whole-state subscription and the composite hook reads it no longer needs, and reads per slice only what its own render shows (spec, The game view; Q4, Q9, Q22).

- [x] The game view has no whole-state subscription; its remaining slice reads are listed in the Landed section. (`usePlaythroughState` is gone; typecheck and lint)
- [ ] Each composite hook read moved to the render, panel, call time or effect that needs it.
- [x] The render guard asserts the game view renders zero times on a write to a slice its render does not read. (`GameViewer.panelRenders.test.tsx`, three layouts; bite: a stray `earlyGo` read failed all three)
- [x] Every ADR-0023 edit the spec's Records section lists is in place. (the amendment and the body lines; the glossary holds both entries)
- [x] The settle after a loaded save reads its inputs from the stores when it runs, not from a render ref (ticket 05 left it). (`loadSettle.test.ts`; hook test "settles over the state a getter returns")
- [ ] The Tools and Help snapshots read the stores at call time; the game view's scene-on-screen adapter that a persona-readers test checks is gone or moved (ticket 05 left it).
- [ ] The Game View Store's state types import nothing from components; the command choices and read-aloud types live in lib or `@/types` (ticket 04 left them).
- [x] No `react-hooks/exhaustive-deps` warning in the game view names a run-control holder field (ticket 03 left about 12). (eslint on `GameViewer.tsx`)
- [x] The narration tools module takes the AI request from the turn transport module, not through a port member that the game view wires (ticket 10 left it). (`narrationToolActions.test.ts` passes a transport dep)

For you: Nothing a player sees changes.

## Landed

Spec rulings (spec session): derived reads are call-time play reads, or one store subscription writing a Game View Store field where something renders the value; the delegate, its `latest` argument and the family refresh are deleted; one guarded store watch replaces the cleanup effect.

Review: two Opus agents ran against `Base`; their findings are folded in (orphan comments, a stale comment, an alias, a TSDoc, a stale-cache bug in `loadSettle.ts`, a per-game host test).

**Remaining slice reads of the game view** (per-slice hooks, listed for the next pass): globalTraits, disabledTraitIds, appliedTraitValues, cascadeOffTraitIds, ownedTraits, entityStats, genericStates, metEntities, strangerAliases, loreToggles, mediaOverrides, worldOptionValues, itemInstances, bodies, runtimeItems, logEntries, gameTime, weather, openingPlacement, isWaitingForAI, fullMessageHistory, gameStates, playerNotes, discoveredEntities, suppressedCharacterNames, memoryPins, personaRef, milestoneSelection, turnTextEdits, memoryNotes, mentionReadings, mentionCorrections, carriedSupporterCopy. The composite hooks add the resolved world, the viewed slices, the page, the stat delta bars, the play log and the calendar.

**Not verified**
- [ ] AC2: each composite hook read moved to its consumer. Not done: the view still renders once on `gameTime`, `globalStats` and history writes, and the guard asserts that one render. Many of the slices above are read only in callbacks, memos and effects and can move to call-time reads. The guard writes none of them.
- [ ] AC6: the Tools and Help snapshots read the chip scene at call time and the `sceneOnScreen` adapter is gone. `toolMemorySource`, `playerViewReach` and the Help worlds still close over render values.
- [ ] AC7: `gameViewState.ts` still imports `ModifierCalloutView` from `components/game/modifiers/types.ts`. That file is in the save-type manifests (nine snapshots), so I did not move it. `CommandChoices` and `TTSProgress` moved into `gameViewState.ts`.
- [ ] Q21: the `bodyPicks` push is still a layout effect that writes the store.
- The mounted `GameViewer` and `GamePanels` suites ran in prepare's gates only, not by hand.
- No test pins a history write, an await, then a controller set against the cleanup watch.

**Changed against the ticket**
- The cleanup between turns runs in a microtask after the write; the effect ran after the render.
- `useProvideGameActions` writes the once-built families into the host during render, so panels can read them in their first render. The write is the same object each time.
- Four tests of the delegating family are gone with the delegate. `GameActionsContext.test.tsx` is rewritten.
- `personaReaders.test.ts` loses three source scans of code that left the view; the store-side scans stay.

**For you**
- Nothing a player sees changes. Load a save with an old trait, open Settings Prompts Preview and Tools Try It, and play a turn with a Stop.
