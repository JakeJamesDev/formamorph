# 04: The Shell and Its Parts

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: the spec lists every part and what it reads (D10, D12); the game view's memoized panels are the in-repo example.

**What to build:** The editor's root draws the layout only. The app bar, save status, history pill, section rail, palette and detail footer, tour parts and dialogs become memoized parts that read their own values (spec, D10, D12). Until its tab is split, one host for the open tab calls the unsplit adapter; hidden tabs keep running (D13).

- [x] Each part named above is its own memoized component and gets no whole-world value or inline prop from the root. — `src/views/worldEditor/`; the redraw test counts each part's own function.
- [x] Library links, Auto Save and leaving run in always-mounted parts that draw nothing. Auto Save and leaving hand out only what a part shows (D10); the library links hand out one whole result until ticket 11. — `LinkingHost.tsx`, `EditorRuns.tsx`.
- [x] Save, discard and export move out of the root with the parts that run them, and stay stable calls across a typed letter. — `EditorRuns.tsx` registers them in one command host that lives as long as the editor.
- [x] "This world has hidden data" reaches the app bar as a yes or no. — `useHasHiddenData` returns a boolean.
- [x] A dialog reads its item when it opens, and stays correct while the world changes behind it. — The existing dialog tests; prepare runs them.
- [x] On mobile, a selection does not redraw the shell. The part that holds the list and the detail redraws only when the detail opens or closes. — Row `Open an entity on its own screen`; the shell does not read detail-open (spec session ruling).
- [x] Rows for both layouts: a save status change redraws only the save status; opening a dialog redraws only that dialog; a switch between Simple and Advanced redraws the parts that differ. — `shell.rows.ts`.
- [x] The parts still read the world through the whole-world hook where they need it; ticket 11 moves them. — No store for world data in this ticket.
- [x] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed. — Listed below. Prepare runs the affected tests before the landing.
- [x] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports). — Below.

For you: Nothing you see changes. Open a world, use the app bar, the dialogs and the tour once on desktop and once at mobile width.

## Landed

**What moved**

- `src/views/WorldEditor.tsx` holds the providers only. The layout and every part are in `src/views/worldEditor/`.
- Save, discard, export and the leave prompt register in `editorCommandsHost.ts`.

**Beyond the ticket**

- The review found two changes in behavior from the move, both fixed: the In Game pane did not split the width evenly, and help ranked the open tab over the tour step. Each has a test in `WorldEditor.inPlay.test.tsx` that failed without the fix.
- The closed Add From Library dialogs take a stable add call, so a link dialog does not redraw them.

**What still redraws** (spec session rulings)

- The Test Bench and tour values renew on a tab or mode switch. Ticket 05 moves them.
- The tour host and the library links read the whole world. Ticket 11 moves them.
- The code rename provider and the mode provider sit above the shell, uncounted. Both only pass their children through.
- The detail panel is not counted until its tab is split (D13).
- The mobile Sections bar keeps its own open state, so a change of layout resets it (D3).

**Guards**

- Focus state in the shell or above it, find state in the shell, and a shell read of the open dialog, the save status or the open tab each failed a row or a test. So did a whole-tab read in the mobile list holder or the palette.

**Test helpers and mocks that changed**

- `src/test/redraws.tsx`: new `countedModule`.
- `WorldEditor.redraws.test.tsx`: counts the part modules and no longer mocks `useAuthoringTour`. New rows in `shell.rows.ts` and `detail.rows.ts`, and two new tests.
- `WorldEditor.inPlay.test.tsx`: loads the browser build of `react-resizable-panels`, since the Node build never lays panels out. `startTour` takes a wrapper.
- `viewportSizing.test.ts` reads `EditorShell.tsx` for the frame. `editorHelpCap.test.ts` also scans `src/views/worldEditor/`.

**Ten files on server-pc** (base `3b4e14986`, both runs at once, two workers each, 344 tests passed in each)

| File (`WorldEditor.*`) | Base ms | Branch ms |
|---|---|---|
| authoringTour | 15249 | 13700 |
| autoSave | 13018 | 11190 |
| fieldIdentity | 28697 | 24011 |
| findFocus | 6340 | 5721 |
| history | 9139 | 8184 |
| historyFieldPulse | 13726 | 12172 |
| openingsTab | 13027 | 12465 |
| scriptSurfaces | 11059 | 10056 |
| scriptsTab | 22402 | 19058 |
| tourStart | 4146 | 3559 |
| **Sum** | **136803** | **120116** |

**Checked in the running app**

- Desktop: New World, Start Tour, and the three panes at 33.3 each.
- Mobile width: the editor, the Sections bar, Entities, the Add From Library picker and the exit prompt.

**Not verified**

- In the app: export, the link dialogs, Replace From Library and the mobile In Game sheet.
- The desktop shell and Android.

**For you:** Nothing you see changes. Open a world, use the app bar, the dialogs and the tour once on desktop and once at mobile width.
