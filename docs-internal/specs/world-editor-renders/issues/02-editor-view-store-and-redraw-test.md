# 02: Editor View Store and Redraw Test

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a wide but mechanical move of editor state with no save-shape change; the Game View Store is the in-repo example.

**What to build:** The state that the World Editor remembers but never saves moves into the **Editor View Store**, one per mounted editor, read through per-value hooks (spec, D3). The find bar becomes the first memoized part. The redraw test starts here, over the real editor on desktop and mobile. Later tickets add their rows to it.

- [ ] The open tab, each tab's selection and sub-tab, the Locations view, the folds per tree, the list filter, the find bar's state, the field a jump asks for and the open dialog are separate values in the store (D3).
- [ ] State that a component sets while it renders stays React state: the opened world's id and the exit prompt (D3).
- [ ] A per-value read whose key changes returns the new key's value in the same render. A test proves it.
- [ ] Each mounted editor makes its own store; a test mounts two and shows that they share nothing.
- [ ] A shared helper counts runs of a part's own function inside its memo. A failure names the part, the layout and the change.
- [ ] Rows for both layouts: a click into another field redraws no part; typing in Find before the search runs redraws only the find bar.
- [ ] The helper takes rows from one file per area, so that parallel tickets do not edit the same table.
- [ ] The glossary gains Editor View Store. A new ADR that extends ADR-0023 records this store; ticket 10 adds the world store to it.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).
