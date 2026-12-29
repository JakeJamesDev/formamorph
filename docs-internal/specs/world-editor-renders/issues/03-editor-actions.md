# 03: Editor Actions

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a mechanical change with an in-repo example, the Game Actions context.

**What to build:** The editor's calls (show a tab, select, navigate to a finding or a hit, open Find, leave) read the stores when they run. One context gives them out as one object that is stable for the editor's life (spec, D4).

- [x] The actions object keeps one identity across a tab change, a selection, a typed letter and an undo. — `WorldEditor.actions.test.tsx`, first test.
- [x] Find, Take Me There, a Bench finding's Open, the tour and undo all go through these actions, and land where they land today. — `src/lib/editorActions.ts`; the existing tests for each pass unchanged.
- [x] A call that pairs the world lists with the world's id, load or saved copy reads all of them from the last commit (D4). A test loads a second world and saves at once: no save holds one world's lists under the other's id. — `WorldEditor.actions.test.tsx`, second test, through the editor's existing Save (spec session ruling).
- [x] An action that runs in the same event as a write reads the new value. — `editorActions.test.ts`. It covers Editor View Store values (spec session ruling).
- [x] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed. — No existing test file changed. Prepare runs the affected tests before the landing.
- [x] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports). — Below.

## Landed

**What moved**

- `src/lib/editorActions.ts` builds the actions. `EditorActionsProvider` gives them out, and `editorActionsHost.ts` holds the context and hooks.
- Save, Auto Save, discard, export, optimize and library linking stay in the editor view (spec session ruling). The leave action calls the existing save.
- `treeCollapse.ts`: `requestReveal` is now stable. `useHistoryReveal` types its tab setter by `RevealTab`.

**Guards**

- The identity test failed when `useEditorActions` returned a new object.
- The save test failed when the save read an old world id.

**Test helpers and mocks that changed**

- No existing helper or mock changed.
- New: `WorldEditor.actions.test.tsx` mocks `useEditorActions` to record each result.

**Ten files on server-pc** (base `a12b5b51b`, both runs at once, two workers each, 344 tests passed in each)

| File (`WorldEditor.*`) | Base ms | Branch ms |
|---|---|---|
| authoringTour | 15274 | 15443 |
| autoSave | 13454 | 13311 |
| fieldIdentity | 29089 | 28307 |
| findFocus | 6434 | 6401 |
| history | 9153 | 9066 |
| historyFieldPulse | 13952 | 13799 |
| openingsTab | 12686 | 13076 |
| scriptSurfaces | 11131 | 11448 |
| scriptsTab | 24202 | 23110 |
| tourStart | 4600 | 4502 |
| **Sum** | **139975** | **138463** |
| **Run duration** | **88 s** | **86 s** |

Review: two agents (standards, spec). Findings folded in.

**Not verified**

- The editor was not checked in the browser preview. The change has no visible part.
- The server's GPU had other work during the timing runs. Both runs had the same load.

**For you**

- No export-shape change.
- No changelog entry. The author sees no change.
- The server timing copies are in `/srv/trash/world-editor-renders-03-timing`.
