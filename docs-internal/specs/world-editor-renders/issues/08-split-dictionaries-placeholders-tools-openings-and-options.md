# 08: Split Dictionaries, Placeholders, Tools, Openings and Options

Status: ready-for-human
Blocked by: 06
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a repeat of ticket 06's pattern on five tabs; the spec settles the two exceptions, the Tool draft and the Openings fallback (D11).

**What to build:** Dictionaries, Placeholders, Tools, Openings and Options run only while their tab is open, in the form that ticket 06 set (spec, D11).

- [x] A test for the risky spot passes before the code moves: an unsaved Tool draft survives a tab change and an edit elsewhere, and stays selected. (`WorldEditor.toolDraft.test.tsx`, green on the base code; it failed with a component-local draft)
- [x] Each of the five adapters has a list half and a detail half, and neither runs while its tab is hidden. (`useWorld*List` and `useWorld*Detail`; the redraw rows count only the open tab)
- [x] The Tool draft lives in the Editor View Store, and the Tools rule counts it as a valid selection. (`toolDraft` in `editorViewState.ts`; `holdsTool`)
- [x] The Openings rule falls back to This World. (`openingsRules.replacement`)
- [x] Each tab's rule file holds its own rule instead of the interim check. (`tabs/<tab>/rules.ts`, 5 files)
- [x] No toolbar runs its tab's list half a second time (spec, D11). (`listEditorToolbar`; `useWorldOpeningsToolbar`. See "What still redraws")
- [x] The Landed section lists every state in the five adapters and says where it went (D3). (below)
- [x] Rows for the five tabs in both layouts: fold a group where the tab has one, select another item, open the tab for the first time, open it again. (`src/test/redrawRows/fiveTabs.rows.ts`)
- [x] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed. (the gates and prepare run them; changes below)
- [x] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports). (table below)

For you: Start a new Tool, leave the tab without saving, edit something else, and come back. The draft should be there.

## Landed

**State of the five adapters (D3)**

| State | Where it went |
|---|---|
| Tool draft (`useWorldToolsAdapter`) | Editor View Store, `toolDraft` |
| Search folds (`useWorldOpeningsEditor`) | Editor View Store, `openingsSearchFolds` |
| Reveal ref `aboveRef` (`useWorldOpeningsEditor`) | Stays a ref in the list half |
| Number box text (`WholeNumberField`, Options) | Stays in that box |
| Placeholders adapter | No state of its own |
| Dictionary adapter | No state of its own; folds were already in the store |

**Beyond the ticket**

- `SplitTab` has a `Footer` component. Tools and Placeholders use it.
- The Openings layout always holds its selection, so a pushed mobile detail stays open while the rule picks This World.
- The Placeholders rule walks the placeholder tree only when the cheaper checks miss.
- `WorldToolDraft` has its own module, so the type closures do not read UI types.

**What still redraws or repeats**

- The Dictionaries and Placeholders search rows keep their delete confirm state in the list, so opening one redraws the list.
- The Openings toolbar reads the tree, because Collapse All needs the parents of a search result.
- The Placeholders footer runs the detail hook a second time.

**Test helpers and mocks that changed**

- `src/test/redraws.tsx`: `RedrawRow` takes `mode`.
- `WorldEditor.redraws.test.tsx`: it counts the five tab modules.
- New: `WorldEditor.toolDraft.test.tsx`, `src/test/redrawRows/fiveTabs.rows.ts`.

**Times on server-pc** (seconds; base `82a50d294`; both runs together, two workers each; load 10 of 24 threads at the start; no gate run during the timing; all 345 tests passed)

| File | Base | Branch |
|---|---|---|
| `authoringTour` | 12.6 | 12.1 |
| `autoSave` | 10.2 | 9.7 |
| `fieldIdentity` | 22.0 | 19.8 |
| `findFocus` | 5.5 | 5.4 |
| `history` | 7.8 | 7.6 |
| `historyFieldPulse` | 11.5 | 11.2 |
| `openingsTab` | 11.7 | 11.2 |
| `scriptSurfaces` | 9.7 | 10.0 |
| `scriptsTab` | 19.2 | 18.5 |
| `tourStart` | 3.5 | 3.6 |
| Sum | 113.7 | 109.1 |

**Not verified**

- Speed in the app. Nobody measured a tab change. This ticket does not change typing, so the `typing` step was not run.
- No test covers the Openings mobile detail when its owner disappears.
- Tools and Options have no mobile "select another item" row. Their pushed detail showed no back arrow in the test, so the rows test a first selection.

**For you**

- Start a new Tool, leave the tab without saving, edit something else, and come back. The draft should be there.
