# 11: The Shell Reads Single Values

Status: ready-for-human
Blocked by: 05, 10
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: D7 and D8 settle how each value travels; ticket 10 holds the example.

**What to build:** The editor's root and its always-present parts stop reading the whole world, so typing no longer redraws the shell. Derived values, the world's identity values and the shared hooks get per-value reads (spec, D7, D8).

- [x] Each derived value in D7 that ticket 10 did not move reaches its readers from the provider's own render, in its own context, and keeps its identity while it is equal. No effect publishes one.
- [x] The world's id, its load, its stored flag, the change from another browser tab and the world metadata get per-value reads.
- [x] Every hook that two or more tabs share, or that the game and the editor share, takes per-value reads. The game's result stays the same. Ticket 10 moved the ones that Effects runs. The Landed section lists all of them, so tickets 12 to 14 only use them.
- [x] The root, the app bar, the save status, the history pill, Find, the Test Bench run, the tour host, the library links and the selection check hold no whole-world read. Neither do the parts that took over the interim host's jobs in ticket 09: the History reveals and place, the open tab's layout, the entity pick, the editor actions' inputs, and the Import Media and Optimize Images runs.
- [x] The redraw test counts every always-mounted part and run, those from ticket 09 included. It fails when one runs for a value it does not read.
- [x] A test shows that the selection check runs when only the Tool draft changes. Ticket 09 proved this for the filters only.
- [x] The `WHOLE_WORLD` list in `worldWrites.rows.ts` is gone. Each part that stays in those rows is named because it reads the value that the row writes.
- [x] The library links hand out single values. A row shows that a typed letter does not redraw a closed Add From Library dialog.
- [x] Rows for Effects in both layouts: one typed letter redraws the detail, the list, the history pill, and the save status when its state changes. An open Test Bench and a running search may redraw too.
- [x] Typing the world's name redraws the app bar.
- [x] A save redraws only the save status, and the history pill when its state changes. Ticket 04's row covers only the fade after a save.
- [x] Rows that ticket 05 left out: new findings with the Test Bench embedded, the counted Test Bench panel on mobile, and the tour's Next, which saves first.
- [x] The redraw test counts the desktop footer.
- [x] A write to a list that the open tab does not show redraws only the history pill, and the save status when its state changes.
- [x] A changelog fragment says what an author notices.
- [x] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [x] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).
- [x] The editor-speed harness runs again: it opens the world library at the app's version. It slows the CPU only for the step that it measures, so the large world's own startup work does not run at 6x.
- [x] The Landed section gives the `typing` step of the editor-speed harness for the base and the branch at 6x, both with the repaired harness.

For you: In a large world, type a long description in Effects. The letters should keep up with you.

## Landed

**Store additions tickets 12 to 14 can use**

- `useWorldSelect(select)`: redraws only when the answer changes.
- `useLiveWorldData(active)`: the whole world while `active`, for a reader that scans all of it.
- `useReadWorld()`: the whole world at call time, with no subscription.
- `useWorldActions()`: the setters and actions.

**Who holds `useLiveWorldData`**

A full scan may use it (spec, D8). Ticket 15 refuses it in any other editor file.

| File | Why it reads the whole world |
|---|---|
| `lib/testBench/useTestBench.ts` | The Test Bench run scans every list. |
| `views/worldEditor/TourHost.tsx` | A tour step's test can read any list. It holds the hook only while a tour runs. |
| `components/authoringTour/InPlayPane.tsx` | The In Game pane shows prompts built from the whole world, only during a tour. |

**Shared hooks and parts that moved for all their callers (D8)**

| Moved | File |
|---|---|
| `useLinkedGallery` | `lib/useLinkedGallery.ts` |
| `useMediaItemActions` | `managers/useMediaItemActions.ts` |
| `useOwnedStatDelete` | `managers/useOwnedStatDelete.tsx` |
| `useImportMedia` | `managers/useImportMedia.tsx` |
| `useAvatarAdd` (new) | `managers/AvatarStore.tsx` |
| `useRig` | `managers/layeredRig.ts` |
| `useMediaEntryActions`, `useSinglePlacement` | `managers/MediaPicker.tsx` |
| `useHasRuleSource` | `components/editor/ImageRuleCog.tsx` |
| `useScriptWrites`, `useAddScript`, `useReadScriptTreeWorld` (new) | `managers/useWorldScriptsAdapter.tsx` |
| `useWorldToolCode` | `managers/useWorldToolsAdapter.tsx` |
| `usePlaceBook` | `managers/routine/RoutineTab.tsx` |
| `useLibraryLinking` | `lib/useLibraryLinking.tsx` |
| `useComponentUpdates` | `lib/useComponentUpdates.tsx` |
| `useRowModels` | `lib/useRowModels.ts` |

**Left for ticket 12:** `useWorldEntityTraitStore`, `useSpendFallback` and `useRemoveEntity`. Only Entities uses them.

**Found and fixed along the way**

- The World Index warmup started its rest time at the write, before the redraw. A slow redraw then counted as rest, and the index built in the middle of typing. The rest now starts after the redraw.

**Test helpers, mocks and tests that changed**

- `src/test/authoredWorldMock.ts`: gives `useAuthoredWorldStore`, `useWorldSelect`, `useReadWorld`, `useLiveWorldData` and `useWorldActions`.
- `src/test/redraws.tsx`: `RedrawRow` takes `thrice`.
- `WorldEditor.redraws.test.tsx`: counts the new parts, `history pill` and `detail panel` among them.
- `src/test/redrawRows/`: `typing.rows.ts` is new. The other row files name the new parts.
- New tests: `SelectionRun.test.tsx`, and one case each in `helpWorld.test.ts`, `MediaPicker.test.tsx` and `useComponentUpdates.test.tsx`.
- `EntityFields.itemLayered.test.tsx` also takes the shared mock.
- No step and no assertion of an existing test changed.
- `tour.rows.ts` has a new row in each layout: a write during a tour that changes no answer.

**Review findings left as they are (judgment calls)**

- Export World and Optimize Images pair the rendered world id with the lists read at the click. No path reaches a click between a world load and its redraw.
- The selection check's rules also run on each store write, to decide whether to redraw. A selection changes only in the effect after the commit (D11).
- Each row file keeps its own lists of part names, as the ruling on named parts asks.

**Times on server-pc** (seconds; base `22898a345`; both runs together, two workers each; all tests passed; timed before the review fixes)

| File | Tests | Base | Branch |
|---|---|---|---|
| authoringTour | 52 | 10.69 | 10.33 |
| autoSave | 16 | 9.21 | 7.89 |
| fieldIdentity | 51 | 18.48 | 16.46 |
| findFocus | 18 | 5.02 | 5.00 |
| history | 22 | 7.12 | 6.45 |
| historyFieldPulse | 21 | 10.49 | 10.22 |
| openingsTab | 42 | 10.09 | 9.83 |
| scriptSurfaces | 33 | 8.36 | 7.95 |
| scriptsTab | 82 | 17.49 | 16.95 |
| tourStart | 13 | 3.09 | 3.07 |
| **Total** | | **100.0** | **94.2** |

**Editor-speed `typing` step at 6x** (ms; main PC; five alternating pairs; timed before the review fixes)

Both builds included main's World Index freeze fix, and both used the repaired harness.

| Pair | Base p50 / p95 / max | Branch p50 / p95 / max | Longest block, base / branch |
|---|---|---|---|
| 1 | 288 / 416 / 416 | 296 / 648 / 688 | 2333 / 3241 |
| 2 | 488 / 848 / 1320 | 240 / 352 / 400 | 2380 / 2573 |
| 3 | 288 / 576 / 616 | 256 / 376 / 448 | 2677 / 3411 |
| 4 | 240 / 648 / 656 | 536 / 1216 / 1232 | 2833 / 2978 |
| 5 | 320 / 472 / 584 | 248 / 792 / 1344 | 2964 / 2357 |
| **Median** | 288 / 576 | 256 / 648 | |

The runs show no clear speed difference. The Entities tab still reads the whole world until ticket 12.

**Not verified:** the change in the running app.
