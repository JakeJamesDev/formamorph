# 14: The Other Tabs Read Single Values

Status: ready-for-human
Blocked by: 09, 11
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a mechanical move of readers to the hooks that tickets 10 and 11 built.

**What to build:** World Details, Dictionaries, Placeholders, Media, Scripts, Tools, Openings and Options redraw only what shows a change (spec, D8). Placeholder and dictionary stores stay as they are until ticket 15.

- [x] No file of these areas holds a whole-world read. A component moves completely in one step and never mixes the two ways (D8). _Checked: grep of the areas. The reads left are in files that tickets 12 and 15 own._
- [x] Tickets 12, 13 and 14 can run at the same time, so each shared file has one owner. This ticket owns `MediaPicker`, `MediaSoundSlot`, `MediaActionRow`, `EditMaskButton`, `LayeredImageEditor`, `LayeredImageParts`, `GenerateImageButton`, `CodeRenameOffer`, `ScopedPlaceholdersSection`, `OptionItemsField` and `DictionaryBookFields`. It leaves the files that tickets 12 and 13 own, and `PlaceholderField`, which ticket 15 owns. _Checked: typecheck; each listed file has no whole-world read._
- [x] A file that only writes uses the stable actions context. _Checked: grep; typecheck._
- [x] This covers the editor's own components that read the world, such as the code rename offer and the image rule controls. _Checked: the redraw rows._
- [x] A delete confirm in Dictionaries or Placeholders opens without a redraw of the list (spec, D11). A row shows it. _Checked: the delete-confirm rows for Dictionary and Placeholders, both layouts._
- [x] The Placeholders footer does not run the detail half a second time. _Checked: by code: the footer has its own hook, and no detail hook. The redraw rows count it as `placeholder footer`._
- [x] The Scripts toolbar and list share one pass over the open view's groups. Today each builds them. _Checked: by code: both read one cached pass for each world object. No test counts the passes._
- [x] A test covers Openings on mobile when the open Opening's owner disappears. The result matches the code before ticket 08 (`82a50d294`). _Checked: `shows This World’s pushed pane on mobile when the open owner is deleted`, run on the branch and on `82a50d294`._
- [x] Rows for these tabs in both layouts: type one letter in a field where the tab has one, and write to a list that the tab does not show. _Checked: `otherTabs.rows.ts`. Media rows are a letter in the name field and a write to Skill groups._
- [x] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed. _Checked: the dom and node suites; final run at prepare._
- [x] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports). _Checked: the table below._

## Landed

Test times on server-pc, with both runs at the same time and two workers each. All ten files passed on both sides. `openingsTab` has one more test on the branch.

| Test file (`WorldEditor.<name>.test.tsx`) | Base `0e01fb7f8` | Branch |
|---|---|---|
| fieldIdentity | 16.6 s | 16.5 s |
| authoringTour | 10.3 s | 10.1 s |
| scriptsTab | 16.6 s | 16.4 s |
| openingsTab | 9.7 s | 9.9 s |
| autoSave | 8.1 s | 7.5 s |
| tourStart | 3.0 s | 3.0 s |
| scriptSurfaces | 8.0 s | 8.3 s |
| historyFieldPulse | 10.0 s | 10.2 s |
| history | 6.4 s | 6.3 s |
| findFocus | 4.9 s | 4.8 s |
| Whole run | 64.1 s | 63.6 s |

**Changed test helpers and mocks**

- `src/test/authoredWorldMock.ts`: mocks for `useAuthoredWorldStoreOptional` and `useReadWorldOptional`.
- `src/test/redrawRows/otherTabs.rows.ts`: new rows.
- `WorldEditor.redraws.test.tsx`: counts `placeholder footer`, `overview form` and `world details`.
- `shell.rows.ts`, `tour.rows.ts`, `typing.rows.ts` and `fiveTabs.rows.ts`: their expected lists name those new counters. No step changed.
- `CodeRenameOffer.test.tsx`: its mock holds Skills.

**Not verified**

- The running app. Only tests checked the change.

**For you**

- Type in a large world on these eight tabs. Judge whether a letter feels faster.

**Mutation check**

- M1 tested-elsewhere: src/views/WorldEditor.scriptsTab.test.tsx
- M2 tested-elsewhere: src/views/WorldEditor.scriptsTab.test.tsx
- M3 tested-elsewhere: src/views/WorldEditor.treeCollapseTabs.test.tsx
- M4 same-behavior: the cache only shares one object. Without a hit, each reader builds an equal one.
- M5 same-behavior: the cache only shares one object. Without it, each reader builds an equal one.
- M6 test: offers Edit Blueprint under the pane, which opens the blueprint
- M7 tested-elsewhere: src/managers/useWorldPlaceholdersAdapter.test.tsx
- M8 test: swaps Generate for Stop while a run is in flight and aborts the provider signal
- M9 known-debt: no test renames with a trait group that changes the result. This ticket only changed where the list comes from.
- M10 known-debt: no test renames a name in a location's Opening. This ticket only changed where the list comes from.
- M11 test: carries a stat rename into a Skill script
- M12 known-debt: only a book name that holds a placeholder chip reads this list during a rename.
- M13 test: offers Edit Blueprint under the pane, which opens the blueprint
- M14 same-behavior: inside a world both values exist. Outside a world both are empty.
- M15 same-behavior: Cancel also closes the dialog, and the close handler clears the same state.
- M16 same-behavior: a controlled dialog only reports a close.
- M17 same-behavior: Confirm also closes the dialog, and the close handler clears the same state.
