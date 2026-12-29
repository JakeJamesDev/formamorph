# 10: Authored World Store

Status: ready-for-human
Blocked by: 06
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: concurrency. The store must keep today's order between a write, its commit and the recorder; a mistake can damage undo or pair a save with the wrong world.

**What to build:** Each world list and the overview live in the **Authored World Store**, and the provider keeps load, save, the recorder and the dirty check (spec, D5, D6). Editor files get per-value hooks. The Effects tab moves first to prove them. The game reads the world as today.

- [x] Tests for two risky spots pass before the code moves: the caret stays in the middle of a field's text while the author types, and one undo restores several lists at once. (`EffectManager.test.tsx` (caret) and `GameDataContext.history.test.tsx` (one undo): green on the base code, each proven red)
- [x] Each world list and the overview are one slice each. A write applies at once, and one edit is still one commit. No copy is published after a commit (D5). (`GameDataContext.test.tsx`, "the per-value hooks": one world in every render; a provider that reads after the commit fails it)
- [x] The dictionaries' state hook takes its state from outside; the library Dictionary Editor keeps its own. (`useDictionaryStoreState` takes a state pair; the library editor passes its own `useState`)
- [x] The whole-world hook keeps its shape and its values for the game. (typecheck, `GameDataContext.test.tsx`; the review compared each field)
- [x] Load, save, rollback, the dirty check and undo keep their code order. The recorder still compares committed values (D6). (review of the diff; `GameDataContext.history.test.tsx`; the recorder still takes the committed values)
- [x] An editor action that runs in the same event as a world write reads the new list. Calls that pair the lists with the world's id, load or saved copy still read the last commit (D4). (`WorldEditor.actions.test.tsx`: the owner of a placeholder the same event added; proven red)
- [x] A save during a load never pairs one world's lists with the other's id, load or saved copy. (`WorldEditor.actions.test.tsx`: save as a second world loads; proven red with a save that reads the store)
- [x] A library editor still hides the world from everything under it, for the per-value hooks too. (`libraryEditor.noWorld.test.tsx`: each per-value hook; proven red)
- [x] The Effects toolbar no longer runs the list half a second time (spec, D11). (each half has its own hook; redraw rows)
- [x] The Effects list and detail, with every shared hook and part they run, read only per-value hooks and the actions context. A row shows that a write to a list they do not read does not redraw them. (import walk from the Effects files; redraw row "Write a list the Effects tab does not read"; one exception in Landed)
- [x] The glossary gains Authored World Store. The ADR from ticket 02 records the store and the rejected copy. (`GLOSSARY.md`, ADR-0027)
- [x] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed. (the affected suites by name; prepare runs them all; the changed helpers are listed in Landed)
- [x] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports). (table below)
- [x] The Landed section gives the `typing` step of the editor-speed harness for the base and the branch at 6x. (table below)

For you: Edit a world over a running game, save, undo a few steps and reload. Everything should match what you did.

## Landed

**What tickets 11 to 14 can build on**

- `src/contexts/authoredWorldStore.ts` has the hooks: `useAuthoredWorld(key)`, `useAuthoredWorldPick(slicesToRead(...))`, `useDerivedWorld(key)`, and an optional form of each.
- The store's `placeholders`, `scripts` and `tools` are the world's own lists. `useDerivedWorld('allPlaceholders')` is what `useGameData().placeholders` gives.
- A list that has its own toolbar part can use `useListEditorRows`. It takes no toolbar fields, so the list half need not run the toolbar half.
- `worldWrites.rows.ts` lists the parts that still read the whole world (`WHOLE_WORLD`). Ticket 11 makes it shorter.

**Shared hooks and parts that moved for all their callers (D8)**

| Moved | Callers outside Effects |
|---|---|
| `useModifierWorld` | `ItemEffectsFields`, `ItemModifiersField`, `ModifiersField`, `ModifierSentence`, `AddModifierMenu`, `SkillResultsField`, `StatTermEditor` |
| `OwnerPicker` (`OwnerList`, `LinkToButton`, `LinkToOwnerButton`, `StatLinkToButton`) | Stat, Trait and Group panels, trees and link panels |
| `useScriptBoxContext`, `useScriptWorldNames` | Stat, Trait, Item and Skill scripts; the Scripts and Tools tabs |
| `useStatEditorWorld` | Stat panels, `StatDescriptorsSection` |
| `useOptionalTraitStore` | Trait panels, `TraitRequiresField`, `useRemoveWorldTrait` |
| `useMediaList` | the game's media readers: `InPlayPane`, `BodyBackdropArt`, `EntityVisual`, `GamePanels`, `InlineNarration`, `EnterWorldWorkspace` and others |

**What still redraws or repeats**

- **For ticket 15:** the Effect's Tags field and `useStatEditorWorld` read the whole Placeholder Store. A write to items, dictionaries or entity groups gives that store a new identity, so it redraws the detail's inner fields. D9 gives that split to ticket 15. The redraw row uses item groups, which the Placeholder Store does not hold.
- Leaving the editor in the same event as a write still reads the last commit's unsaved-changes flag, as before.

**Test helpers and mocks that changed**

- `src/test/redraws.tsx`: `RedrawRow` takes `still`, `act` gets the world context, and each counted part has a `Profiler`. `WorldEditor.redraws.test.tsx` asserts `still`.
- `src/test/authoredWorldMock.ts`: new. It gives the per-value hooks from a suite's own `useGameData` mock.
- One mock line for it in: `CodeRenameOffer`, `EntityEditorModal.tabs`, `useScriptWorldNames`, `EntityManager.rename`, `GroupManager`, `LocationConnections`, `LocationManager` and `.rename`, `PlaceholderManager` and `.rename`, `SortableTree`, `StatGroupManager`, `StatManager` and `.bodySliders`, `.preview`, `.testCode`, `TraitManager` and `.preview`, `.rename`, `.sliderPins`, `WorldDetailsManager` and `.chipOptions`, `useWorldOpeningsEditor`.
- `EntityFields.itemLayered.test.tsx` mocks `useAuthoredWorldOptional` itself, because it loads the real provider module.
- `DictionaryTree.test.tsx` passes its books as a state pair.
- No step and no assertion of an existing test changed.

**Review findings left as they are (judgment calls)**

- `listEditorToolbar` keeps the local variable that looks redundant. `react/display-name` fails without it.
- The shared mock repeats a small part of the store's identity rule.

**Times on server-pc** (seconds; base `82a50d294`; both runs together, two workers each; load 5 of 24 threads at the start; no gate run during the timing; all 406 base and 410 branch tests passed)

| File | Base | Branch |
|---|---|---|
| `authoringTour` | 12.9 | 13.1 |
| `autoSave` | 10.4 | 10.3 |
| `fieldIdentity` | 22.6 | 22.1 |
| `findFocus` | 5.5 | 5.6 |
| `history` | 8.1 | 8.1 |
| `historyFieldPulse` | 12.3 | 12.1 |
| `openingsTab` | 13.4 | 13.4 |
| `scriptSurfaces` | 10.3 | 10.2 |
| `scriptsTab` | 21.9 | 22.1 |
| `tourStart` | 3.9 | 4.0 |
| Sum | 121.3 | 121.0 |

`WorldEditor.redraws.test.tsx` took 12.4 s on the base (61 tests) and 13.1 s on the branch (65 tests).

**Typing step of the editor-speed harness at 6x** (input to paint, ms; main PC, large generated world; runs alternate)

| Pair | Base p50 | Branch p50 | Base p95 | Branch p95 |
|---|---|---|---|---|
| 1 | 416 | 328 | 664 | 464 |
| 2 | 408 | 328 | 688 | 456 |
| 3 | 712 | 664 | 904 | 1008 |
| 4 | 520 | 496 | 832 | 736 |
| 5 | 1752 | 688 | 2176 | 864 |

- Pairs 1 and 2 ran on a quiet machine. Other sessions loaded it from pair 3 on.
- The branch has the lower p50 in all five pairs, and the lower p95 in four.
- Do not compare these numbers with the older 264 to 288 ms. The harness changed, see below.

**Found while measuring (both on the base too, not fixed here)**

- The harness does not run today. `testing/editor-speed/run.mjs` opens `worldsDB` at version 2, and the app uses version 3. Scratch copies opened it without a version, and throttled only the typing.
- The large world freezes the editor for about 20 s at 1x: 500 ms after it opens, and again 500 ms after each pause in editing. `useWorldIndexWarmup` builds the World Index on the main thread. `presenceOf` in `src/lib/entityPlaces.ts` works out the reach of every Start again for each location. This is in a released build.
**Not verified**

- The running app. Tests and the speed harness cover the change.

**For you**

- Edit a world over a running game, save, undo a few steps and reload. Everything should match what you did.
