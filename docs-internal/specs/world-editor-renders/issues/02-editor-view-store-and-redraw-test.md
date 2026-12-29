# 02: Editor View Store and Redraw Test

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a wide but mechanical move of editor state with no save-shape change; the Game View Store is the in-repo example.

**What to build:** The state that the World Editor remembers but never saves moves into the **Editor View Store**, one per mounted editor, read through per-value hooks (spec, D3). The find bar becomes the first memoized part. The redraw test starts here, over the real editor on desktop and mobile. Later tickets add their rows to it.

- [x] The open tab, each tab's selection and sub-tab, the Locations view, the folds per tree, the list filter, the find bar's state, the field a jump asks for and the open dialog are separate values in the store (D3).
- [x] State that a component sets while it renders stays React state: the opened world's id and the exit prompt (D3).
- [x] A per-value read whose key changes returns the new key's value in the same render. A test proves it.
- [x] Each mounted editor makes its own store; a test mounts two and shows that they share nothing.
- [x] A shared helper counts runs of a part's own function inside its memo. A failure names the part, the layout and the change.
- [x] Rows for both layouts: a click into another field redraws no part; typing in Find before the search runs redraws only the find bar.
- [x] The helper takes rows from one file per area, so that parallel tickets do not edit the same table.
- [x] The glossary gains Editor View Store. A new ADR that extends ADR-0023 records this store; ticket 10 adds the world store to it.
- [x] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [x] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).

## Landed

**Evidence for the criteria**

- Store values: `src/lib/editorViewState.ts`. Only find state that another part reads is there (spec session ruling). The query, options, index and replace text stay in the find bar.
- Same-render key change: `storeSlice.test.tsx`, "returns the new key's value in the same render".
- Own store per editor: `WorldEditor.viewStore.test.tsx`.
- Redraw test: `WorldEditor.redraws.test.tsx`, helper `src/test/redraws.tsx`, rows in `src/test/redrawRows/`.
- Each new guard failed with its bug put back: root state on focus, root state on typing, a mirrored query in the find bar, a shared store, and no re-read on a new key.
- ADR-0027 and the glossary entry record the store.

**How the redraw test counts**

- A part that must not redraw must have zero runs of its function.
- A listed part must commit exactly once. On mobile, the first letter runs the find bar a second time, and React discards that run with no commit.

**Test helpers and mocks that changed**

- New: `src/test/redraws.tsx` and two row files.
- `WorldEditor.focusRenders.test.tsx`: deleted "does not run the editor root again" and its `useAuthoringTour` mock (spec session ruling). The rows "Click into another field" and "Click into Search World and out again" replace it. The blur and undo test is unchanged.
- `storeSlice.test.tsx`: one new test.
- No other mock or helper changed.

**Ten files on server-pc** (base `eafe113a1`, both runs at once, two workers each)

| File (`WorldEditor.*`) | Base s | Branch s |
|---|---|---|
| authoringTour | 15.3 | 15.2 |
| autoSave | 13.3 | 13.8 |
| fieldIdentity | 28.3 | 28.8 |
| findFocus | 6.8 | 6.4 |
| history | 9.2 | 9.1 |
| historyFieldPulse | 12.2 | 12.0 |
| openingsTab | 12.8 | 12.5 |
| scriptSurfaces | 11.3 | 11.3 |
| scriptsTab | 23.7 | 23.1 |
| tourStart | 4.6 | 4.9 |
| **Run duration** | **86.1** | **85.9** |

All 341 tests passed on both.

Review: two agents (standards, spec). Findings folded in.

**Not verified**

- The browser preview check covered Search World navigation and tab changes on desktop only. Mobile has test coverage only.
- `useStoreSlice` also serves the game's stores. Its new key handling has unit coverage only.

**For you**

- No export-shape change.
- No changelog entry. The author sees no change.
- `EditorFindBar.tsx` has one new Fast Refresh warning, because it exports the `useFindBarView` hook beside the component.
- The server timing copies are in `/srv/trash/world-editor-renders-02-timing`.
