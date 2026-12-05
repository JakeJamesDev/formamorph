# Spec: Catalog Pilot

Status: ready-for-human
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move is mechanical, and the mounted tests prove the English text is equal. The value is in the numbers, which need care, not depth.

## Problem Statement

The Translation Setup effort built the catalog, and almost no app text uses it. About 470 app components still hold English text inline. A translator cannot work on text that is not in the catalog.

Nobody knows what the move of one area costs. The setup moved proof strings only, so these facts are unknown:

- How long one area takes.
- How many tests need an edit.
- How much text the hardcoded-string check cannot see, because it reads JSX text and attributes only.
- Which shared helpers hold text that more than one screen shows.

A spec for the whole app written without those facts would guess its ticket sizes and its guard design.

## Solution

Move one area, the Load Game dialog, to the catalog, and measure the move.

- A player sees no change. Every English sentence reads as before.
- The area goes on the hardcoded-string check's list.
- The effort ends with a measurement report. The next spec, for the rest of the app, starts from it.

Rulings from the grill:

- **Q1.** The pilot area is the Load Game dialog.
- **Q2.** This effort is the pilot only. The rest of the app gets its own spec.
- **Q3.** The boundary is the dialog and its save list. Shared helpers stay as they are, and the pilot lists each one.
- **Q4.** The pilot moves every string by hand and counts the strings that the check did not see. It builds no guard for plain code.

## User Stories

1. As a player, I want the Load Game dialog to read as it does today, so that the move changes nothing for me.
2. As a player, I want every error message of the dialog to keep its words, so that a failed load, export, delete or import tells me the same thing.
3. As a player with one save or many, I want counts and dates in the dialog to read correctly, so that plural forms and date formats stay right.
4. As a translator, I want every sentence of the dialog under a key, so that I can translate the whole screen.
5. As a translator, I want each dynamic value as a named placeholder, so that I can move it inside the sentence.
6. As a translator, I want a sentence with a world name in quotes to be one key, so that I do not translate fragments.
7. As a developer, I want a hardcoded string in the dialog or its save list to fail the lint, so that moved text does not come back inline.
8. As a developer, I want the dialog's keys grouped under one screen name, so that I find them and the test gate selects the right tests.
9. As a developer, I want a list of the shared helpers that still hold text for this screen, so that the next spec plans their move once.
10. As the spec author of the whole-app move, I want the time for the move, so that I can size one ticket per area.
11. As the spec author, I want the string count by form, so that I know how much of an area the check covers.
12. As the spec author, I want the count of tests that needed an edit, so that I know the test cost of 1,650 test files.
13. As the spec author, I want each string the check missed, with its form, so that I can design the guard for plain code from real cases.
14. As the spec author, I want each key-naming choice the pilot had to make, so that the guide holds the habit before many tickets run in parallel.
15. As a developer, I want the guide to gain every rule the pilot found missing, so that the next area starts from it.

## Implementation Decisions

- **Area.** The Load Game dialog component and the save list component it draws. Every string a player can read in those two moves, in all four forms: JSX text and attributes, text built from templates and passed as a prop, messages set in handlers, and import skip causes.
- **Stays out, and gets listed.** Text that a shared helper owns: the confirm dialog's own buttons, the import report message, the shared import and storage causes, shared tooltips. The report names each helper and the strings this screen shows through it.
- **Stays inline.** Developer text: console messages and thrown developer errors.
- **Namespace and keys.** The `game` namespace, one group for the screen. Names follow the guide: camelCase, named by what the text does, never built at runtime.
- **English is equal.** Each catalog sentence equals the inline sentence of today, character for character. The move is not a copy edit. A sentence that reads wrong is reported, not changed.
- **Joined text becomes one key.** A sentence built from a ternary or a fallback fragment (for example a fallback world name inside a longer sentence) becomes whole sentences with placeholders. If two inline variants exist, two keys exist.
- **Plurals and dates.** A count uses the plural key forms. A date or number uses the format module from the setup effort.
- **The default name of an imported save.** It is text the player reads, so it comes from the catalog at import time. The stored save keeps the name it got. No stored data changes shape.
- **The check.** The two files go on the area list of the hardcoded-string check. This is the first real entry, so the pilot also proves the check runs in the lint and in the changed-file lint with a non-empty list.
- **The test language.** The area's keys get entries in the test-only language `qaa`, so a pass in that language shows any text that did not move.
- **The measurement report.** Written in this spec's `## Landed` section:
  - Wall-clock time for the move, split into the move itself and the test work.
  - String count by the four forms.
  - Tests that needed an edit, with the reason for each.
  - Strings the check did not flag before the move, by form. Method: list the area in the check first, run it on the unmoved files, and compare its output with the full string list.
  - Strings the `qaa` pass still showed in English, each named as a shared helper's or as a miss.
  - Key-naming choices made, and guide lines added.
- **The guide.** The translation guide gains each rule the pilot needed and did not find there.
- **No changelog entry.** A player sees no change.
- **No export-shape change.**

## Testing Decisions

A good test here reads what the player reads. It does not assert on keys or on calls to the translation function.

- **Seam 1: the mounted tests that exist today** for the dialog and for the save list. They assert English text. They stay as they are, and green means the English text is equal after the move. A test that needs an edit is a cost: the report counts it and gives the reason. An edit never weakens an assertion.
- **Seam 2: the hardcoded-string check** with the area listed. Proof that it bites: put one inline string back in each file, see the lint fail and name it, then restore the file.
- **No new test for plain-code strings** (Q4). The `qaa` pass is manual, through the dev route for the UI Language, and its result goes in the report.
- Prior art: the Library group-name proof case from the setup effort, and the check's own fixture tests.

## Out of Scope

- Any other area of the app, the account site, the shell or the server.
- The move of shared helpers' text.
- A guard for user-facing text in plain code.
- Translations, the visible UI Language setting, and the account language field.
- Copy edits to the dialog's text.
- A generated pseudo-language.

## Further Notes

- The next spec, for the rest of the app, is written after this one closes, from the report.
- The dialog is 536 lines and its save list is 174 lines. The dialog has 21 text queries in its own mounted test file.

## Landed

The measurement report. Times are one agent session's wall clock on 2026-12-04, read from `date` at each step.

### ⏱️ Time

| Step | Time |
|---|---|
| Read the spec and guide, list the area, run the check on the unmoved files | 21:38 → 21:40, about 2 min |
| The move: 47 places, 46 keys, both files | → 21:41:16, about 2 min |
| Test work: run the two mounted test files, no edit needed | 5 s wall, 20 tests green |
| Proof the check bites, `qaa` pass in the preview, guide lines | 21:42 → 21:45, about 3 min |
| Review gates (typecheck, changed-file lint, affected tests) | 116 s |
| Code review and fold-in | about 2 min |
| **Total to the report** | **about 9 min** |

An agent session does the move in minutes. The cost of a whole-app ticket is the gates and the review, not the move.

### 🔢 Strings by form

A "place" is one string in the old code. A key can serve two places (`dragToReorder` serves both files).

| Form | Places | Flagged by the check before the move |
|---|---|---|
| A. JSX text and attributes, literal or in a `{…}` expression | 27 | 13 |
| B. Text a component gets through a prop and draws elsewhere (`ConfirmDialog` title and description, `pickLabel`, `getPickLabel`) | 9 | 0 |
| C. Text set in handlers or helpers (loading message, toast headlines, the default imported name, the fallback file name, the `3h 6m` game time) | 8 | 0 |
| D. Import skip causes | 3 | 0 |
| **Total** | **47** | **13** |

The check printed 15 lines for those 13 places: it split two sentences into fragments (`save` of `{n} save{s}`, and the two halves of the blocked-world sentence around its value).

### ❌ Strings the check did not flag, form A

| Line (old) | Text | Why it was missed |
|---|---|---|
| Dialog 102, SaveList 73 | `Drag to reorder` | `tip` is not on the attribute list |
| SaveList 105, 119 | `Export save`, `Delete save` | `tip` again |
| SaveList 110, 124 | `` `Export save “${name}”` ``, `` `Delete save “${name}”` `` | Template literal in `aria-label` |
| Dialog 412 | `'a world'` | `??` fallback inside `{…}` |
| Dialog 435 | `'Load Game'` | `title ?? '…'` default |
| Dialog 468 | `'Saves'`, `` `Saves / ${…}` `` | Ternary inside `{…}` |
| Dialog 513 | `'Processing…'` | `\|\|` fallback inside `{…}` |
| Dialog 516–517 | Both busy notes | Ternary inside `{…}` |

Every place of forms B, C and D was missed, as the guide's known limit says. The check sees literal JSX text and literal values of listed attributes only.

### 🧪 Tests that needed an edit

None. [`LoadGameDialog.test.tsx`](../../../src/components/modals/LoadGameDialog.test.tsx) (17 tests) and [`SaveList.test.tsx`](../../../src/components/modals/SaveList.test.tsx) (3 tests) pass unchanged. The shared setup loads the real English catalog, so the English assertions still hold.

### 🌐 The `qaa` pass

Through `#dev?uiLanguage=qaa` and `modal=menu`, with two seeded saves: the root, a folder, the save rows and their labels, the blocked-world dialog, the delete confirm, and a bad-file import. Every string of the two files showed in `qaa`. These stayed English, and all belong to shared helpers:

| Shown | Owner |
|---|---|
| `Close` | The dialog's close button, [`dialog.tsx`](../../../src/components/ui/dialog.tsx) |
| `Cancel`, `Confirm` | [`ConfirmDialog`](../../../src/components/ConfirmDialog.tsx) defaults |
| `Couldn't import cut.json.` | `importReportToast` in [`importFiles.ts`](../../../src/lib/importFiles.ts) |
| `View Details →` | `toastError` in [`linkToast`](../../../src/lib/linkToast.tsx) |
| `12/4/2026, 9:42:42 PM` | `formatDate`: `qaa` formats as `en` by design |

Not reached in the pass, and also owned by shared helpers: `storageCause` (`The storage is full.`, `Formamorph cannot save the save.`), `importSummaryToast` (`Imported 2 saves`), `writtenCause` messages (`This save requires a Formamorph update.`), `supporterCopyBlock('exportSave')`, and the `NeedsVersion` badge (`Update Required`, `Update`). The `ImportNoun` `{ one: 'save', many: 'saves' }` stays inline in the dialog: it is a fragment those helpers put in their own sentences, so it moves with them. Callers' text stays with the callers: the Save dialog in [`MenuModal.tsx`](../../../src/components/modals/MenuModal.tsx) passes its own `title`.

No string of the area was a miss.

### 🔑 Key-naming choices

- One group, `game.loadGame`, for both files. The save list is drawn only by this dialog and the design-system showcase.
- A `??` fallback inside a sentence → a second whole sentence ending in `Unnamed` (`switchWorlds` / `switchWorldsUnnamed`, `otherWorld…`, `worldNotInstalled…`). Picked with `!= null`, so the old `??` rule holds.
- A count with an optional tail → two plural keys (`folderSaves`, `folderSavesLastPlayed`).
- A value with units → its own key (`gameTime`, `{{hours}}h {{minutes}}m`), passed into `saveTimes`.
- A label with and without the item name → `exportSave` / `exportSaveNamed`, `deleteSave` / `deleteSaveNamed`.
- A dialog title → its own key ending in `Title`, even when the words match a tooltip (`deleteSaveTitle` and `deleteSave` both read `Delete save`).
- The export's fallback file name (`save`) moved as `exportFileName`. The spec does not name it, but a player reads it.

### 📘 Guide lines added

In [`src/i18n/README.md`](../../../src/i18n/README.md):

- Under "Pass a value", a table: a fallback inside a sentence, an optional tail, a value with units, a label with and without a name, a dialog title, and a noun a shared helper uses.
- Under the check's known limit, its three blind spots inside JSX: strings in `{…}`, attributes off its list (`tip`, `description`), and strings set in handlers.

### ⚠️ For the spec author

- **One value changed.** The delete confirm passes `name ?? ''`. While it fades out after a close, it used to read `Delete “undefined”?`; now it reads `Delete “”?`. A player can see neither in practice.
- **Sentences that read wrong, kept as they are:** `This save belongs to “another world”` and `“a world”` put the fallback in quotes, as if it were a name. `Saves / ` shows with an empty name for a moment while a folder closes.
- **Numbers are raw.** `{{count}}`, `{{hours}}` and `{{minutes}}` are plain numbers, as before and as the guide's plural example shows. A count of 1,000 gets no grouping. The guide says `formatNumber` is the only way to format a number, so the whole-app spec should decide whether plural counts go through it.
- **Text now stored in the UI Language:** the default name of an imported save and the fallback file name of an export. The spec asked for the first. A save imported under `qaa` keeps its `qaa` name.
- **The check's gaps cover most of the text** (34 of 47 places). A guard for plain code and for `{…}` expressions would close most of them. The table above holds the real cases.

**Not verified:** tooltip text on hover in the browser. The tooltips read the same keys as the button names, which the `qaa` pass read.

**For you:** open the Load Game dialog with a few saves and read it once in English. It should look exactly as before.
