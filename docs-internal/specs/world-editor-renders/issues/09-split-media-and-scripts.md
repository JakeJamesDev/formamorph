# 09: Split Media and Scripts

Status: ready-for-human
Blocked by: 07, 08
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: the spec settles each exception of these two tabs (D10, D11), and a risky-spot test covers each one first.

**What to build:** Media and Scripts run only while their tab is open. An import finishes after the author leaves Media, and a jump into Scripts opens the right view (spec, D10, D11). As these are the last two tabs, the interim host goes.

- [x] Tests for two risky spots pass before the code moves: an import that finishes after the author leaves Media keeps its files, and a jump from another tab to a script in another Scripts view opens that view.
- [x] Import Media runs in an always-mounted part. Its downscale prompt still shows only on the Media tab.
- [x] The image optimize run also outlives the tab, and its progress is a value in the Editor View Store.
- [x] The Media filter and its empty frame, the search folds, a refused script edit, the script to focus and the last shown script live in the Editor View Store.
- [x] The Media rule reads the filter, so a blank card stays selected under No Images. A deleted image falls back to the gallery's last image, or to nothing.
- [x] Each of the two rule files holds its own rule. No interim check is left in any tab. History and the Media rule give the same answer for a hidden Media tab, or the Landed section says why they differ.
- [x] No toolbar runs its tab's list half a second time (spec, D11).
- [x] The Landed section lists every state in the two adapters and says where it went (D3).
- [x] The interim host and every hidden-tab run are gone.
- [x] Each job that the interim host still does has its own small part or hook: the editor actions, the History reveals and place, the canvas's links to History, the open tab's layout and palette scope, and the end of the JSON worker. The Landed section lists each job and its new place.
- [x] The selection check reads the selections, the Tool draft and the Media filter itself. Today it runs again for them only because the interim host redraws. A test shows that it still runs when only one of them changes.
- [x] Rows for the two tabs in both layouts: fold a group, select another item, open the tab for the first time, open it again; and Find moving to a hit on another tab.
- [x] The mobile back arrows from `b26c13788` stay in every Media and Scripts detail. `WorldEditor.mobileBack.test.tsx` passes unchanged.
- [x] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [x] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).

For you: Import several large images and switch tabs at once. The images should be in Media when you return.

## Landed

**State of the two adapters (D3)**

| State | Where it went |
|---|---|
| Media filter | Editor View Store, `mediaFilter` |
| Media empty frame | Editor View Store, `mediaEmptyFrame` |
| Media grouping, Largest First (`useMediaViewPrefs`, removed) | Store, `mediaGrouping`, `mediaLargestFirst`; saved per device |
| Image optimize progress and abort handle (the host) | Progress: store, `optimizeProgress`. Handle: a ref in `OptimizeImagesRun` |
| Import Media run (`useImportMedia`) | Stays its own state, in `ImportMediaRun` |
| Refused script edit | Store, `scriptRefused` |
| Script to focus | Store, `scriptFocus` |
| Scripts view (the hook's saved copy, removed) | Store, `scriptsView`; saved per device |
| Last shown selection (`shownSelection` ref) | Store, `scriptShown` |
| Latest-value refs (`latest`, `latestAdd`) | Stay refs, in `useAddScript` and `ScriptsRun` |
| Search folds | Neither adapter held one. Scripts folds were already in the store |

**The host's jobs and their new places**

| Job | New place |
|---|---|
| Editor actions | `useProvideActionInputs`, called by `HistoryHost` before the History reveal |
| History reveals and the field flash | `HistoryHost` (`FieldRevealContext`) |
| History place of a Step | `HistoryPlaceRun` |
| Canvas links to History | `HistoryHost` (`LocationLinksContext`, `EntityPickPart`) |
| Open tab's layout, back, fills and palette scope | `ShapeHost` |
| Surface tabs | `SurfaceRun` |
| Selection rules | `SelectionRun`, which now reads its inputs itself |
| Import Media, Optimize Images | `ImportMediaRun`, `OptimizeImagesRun` |
| Script view follow-up, help Insert | `ScriptsRun` |
| Saved view values | `ViewPrefsRun` |
| End of the JSON worker | `JsonWorkerRun` |
| Overview's right column | `OverviewDetail` in `detailParts.tsx` |

**History and the Media rule differ on purpose.** `opens` asks the world alone, so a jump opens a card that the filter hides now. `keeps` also reads the filter, grouping and search.

**Beyond the ticket**

- Grouping, Largest First and the Scripts view are store values (spec session ruling).
- Desktop: a switch between Simple and Advanced no longer redraws the detail footer. Its redraw row lost that part.
- Media has no groups to fold, so it has no fold row. A Media item has no text that Find lands on, so the Find row uses Scripts.
- `useWorldMediaEditor`, the composed Media tab, had only the panel tests as callers. It moved to `src/test/mediaTabBench.tsx`.
- The Import Media downscale question and file input no longer sit in the Media toolbar. The question now also shows while the Test Bench covers that toolbar, and Import Media works there.
- On the dev `layeredEditor` route, each return to Media selects the Layered Image again.
- ADR-0027 now says that the device keeps three of the store's values.

**What still repeats**

- The Scripts toolbar builds the open view's parents, and the list half builds them again.

**Test helpers and mocks that changed**

- `WorldEditor.redraws.test.tsx`: it counts the Media and Scripts tab modules.
- `redrawRows/shell.rows.ts`: the desktop mode-switch row lost `detail footer`.
- `src/test/mediaTabBench.tsx`: it holds the composed Media tab. No test that uses it changed.
- New: `redrawRows/mediaScripts.rows.ts`. New tests in `WorldEditor.mediaTab.test.tsx` and `WorldEditor.scriptsTab.test.tsx`.

**Times on server-pc** (seconds; base `b26c13788`; both runs together, two workers each; load 8 to 14 of 24 threads; base 345 and branch 350 tests passed)

| File | Base | Branch |
|---|---|---|
| `authoringTour` | 18.7 | 19.9 |
| `autoSave` | 15.4 | 15.4 |
| `fieldIdentity` | 29.7 | 34.0 |
| `findFocus` | 9.5 | 8.7 |
| `history` | 12.7 | 12.9 |
| `historyFieldPulse` | 19.2 | 18.3 |
| `openingsTab` | 23.2 | 20.1 |
| `scriptSurfaces` | 17.6 | 16.1 |
| `scriptsTab` | 28.4 | 33.4 |
| `tourStart` | 4.9 | 6.0 |
| Sum | 179.3 | 184.8 |

`scriptsTab` has new tests. `fieldIdentity` ran again alone, one worker, base and branch in turn: 28.5 and 29.4, then 25.2 and 22.5. No steady difference showed.

**Not verified**

- Speed in the app. Nobody measured a tab change. This ticket does not change typing, so the `typing` step was not run.
- Nothing was checked in a browser.
- No test changes the Tool draft alone to prove that the selection check runs. The filter, search and grouping tests prove it for those three.
- The redraw test does not count the new always-mounted `...Run` parts. An extra run of one would go unseen.

**For you**

- Import several large images and switch tabs at once. The images should be in Media when you return.
