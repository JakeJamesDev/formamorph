# 06: First Split Tabs

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: D11 settles the design; these three adapters hold no state of their own, so they set the pattern for tickets 07 to 09.

**What to build:** Entities, Effects and Skills run only while their tab is open, as a list half and a detail half (spec, D11). A new always-mounted part checks every tab's selection after each commit. The author sees the same tabs and selections.

- [x] Tests for two risky spots pass before the code moves: an item deleted while its tab is hidden clears its selection, and a placeholder moved between owners while it is selected stays selected. (`WorldEditor.hiddenSelection.test.tsx`, 5 of 5 on the base code)
- [x] Each of the three adapters has a list half and a detail half, and neither runs while its tab is hidden. The composed form stays for the library editors. (`useWorld*List` and `useWorld*Detail`; the redraw rows count only the open tab)
- [x] Each tab has one file for its rules: whether a selection is still valid, and what replaces it. Entities, Effects and Skills get pure rules. The 11 unsplit tabs get an interim check that asks the mounted adapter (D11). (`tabs/<tab>/rules.ts`, 14 files)
- [x] One always-mounted part applies the rules in an effect after the commit, never inside a store write. (`tabs/SelectionRun.tsx`; with it off, the three "clears ... selection" tests failed)
- [x] History and jumps ask about a hidden tab through the same rules. (History asks `TAB_RULES[tab].opens`; a jump writes the selection, and `SelectionRun` checks it after the commit)
- [x] Each confirm dialog of these tabs is its own part and reads the item when it opens. (`RemoveEntityDialog.tsx`; Effects and Skills have no confirm dialog)
- [x] Rows for the three tabs in both layouts: fold a group, select another item, change a sub-tab, open the tab for the first time, open it again. (`src/test/redrawRows/splitTabs.rows.ts`)
- [x] A changelog fragment says what an author notices. (`docs-internal/changelog.d/world-editor-renders-06.md`)
- [x] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed. (the gates and prepare run them; changes below)
- [x] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports). (table below)

For you: In a large world, click between Entities, Effects and Skills. Each should open faster than before, with its selection and folds kept.

## Landed

**Beyond the ticket**

- The review found that selecting a row drew the list twice and the toolbar once. A newly recorded reveal now redraws nothing (`drawsSame`, `useStoreSlice`).
- Opening the delete dialog no longer redraws the list.

**What still redraws or repeats**

- Each split tab's toolbar runs the list half a second time.

**For tickets 07 to 09**

- The redraw harness does not count `desktop footer`, because `ListPane` references it locally.
- Only the test benches use the composed `useWorld*Adapter` hooks of the three tabs.

**Test helpers and mocks that changed**

- `src/test/redraws.tsx`: `RedrawRow` takes `twice` and `world`.
- `WorldEditor.redraws.test.tsx`: it counts the three tab modules.
- `src/test/redrawRows/detail.rows.ts`: the mobile "Open an entity on its own screen" row lists the split parts.
- Ticket 05's rows, after the rebase: the palette no longer redraws when its scope stays the same. `tour.rows.ts` drops it from the desktop tab step. "Select a location without running the Bench" proves the click through the detail part instead.
- `WorldEditor.entitiesTab.test.tsx`: `drop` takes the last mounted drag context, not the last drawn one.

**Times on server-pc** (seconds; base `2a924a3b1`; both runs together, two workers each; load 11 of 24 threads at the start; no gate run during the timing; all tests passed)

| File | Base | Branch |
|---|---|---|
| `authoringTour` | 16.1 | 15.8 |
| `autoSave` | 13.1 | 13.0 |
| `fieldIdentity` | 28.9 | 27.4 |
| `findFocus` | 6.7 | 6.2 |
| `history` | 9.2 | 9.7 |
| `historyFieldPulse` | 14.0 | 13.6 |
| `openingsTab` | 14.2 | 13.2 |
| `scriptSurfaces` | 12.2 | 11.8 |
| `scriptsTab` | 23.3 | 22.2 |
| `tourStart` | 4.0 | 3.9 |
| Sum | 141.6 | 136.7 |

**Not verified**

- Speed in the app. Nobody measured a tab change or the typing step. The changelog claims less work, not speed.

**For you**

- In a large world, click between Entities, Effects and Skills. Each should open faster than before, with its selection and folds kept.
