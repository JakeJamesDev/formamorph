# 04: Shared Helpers

Status: ready-for-human
Blocked by: 01, 02, 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the pilot's pattern, and the unedited tests check the English. The scope is clear from the pilot's list of helpers.

## What to build

The text that shared components and helpers own moves to the `shared` namespace, so that no area ticket needs a second pass.

**Owns:** the UI primitives folder, the confirm dialog, the drag-and-drop helpers, and the helper modules that the pilot's report lists: the toast helpers, the import report and summary messages, the storage and written-import causes, the Supporter Copy block text, and the version badge.

- Dialog buttons (Close, Cancel, Confirm) have one key each.
- A noun that a helper puts in its own sentence becomes whole sentences. Either the helper holds one sentence per caller kind, or the caller passes a key. No joined fragments. Callers in other tickets' files keep working with no edit, or get the smallest edit that keeps them equal; report each such edit.
- English is equal. A sentence that reads wrong moves as it is and is reported.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog. The guard's line for this ticket is on and the lint passes. Line 04 `on: true`; ESLint on every owned file: 0 findings; the ticket gates' changed-file lint passed.
- [x] The guard bites: one string of each form present goes back inline, the lint fails, the file is restored. Linted in memory at the real paths (files never changed): JSX text (`ConfirmDialog.tsx:80`), expression (`breadcrumb-picker.tsx:197`), prop (`list-detail.tsx:27`), handler (`multi-select.tsx:787`) and plain module (`importFiles.ts:80`) each gave `i18next/no-literal-string`; a default value and an all-caps const each gave the guard selector.
- [x] The Load Game dialog in the test language shows no English from a shared helper. Record the pass through the dev route. `#dev?view=mainMenu&modal=menu&uiLanguage=qps`, one good save and one bad file imported: the toast reads `Íḿþöŕţéð 1 šáṽé. / Çöûļðñ'ţ íḿþöŕţ cut.json. / … / Ṽíéŵ Ðéţáíļš →`, the close button `Çļöšé`, the delete confirm `Çáñçéļ` and `Çöñƒíŕḿ`. Frames: [qps-import-toast](../../../../.scratch/catalog-move-04/frames/qps-import-toast.png), [qps-delete-confirm](../../../../.scratch/catalog-move-04/frames/qps-delete-confirm.png).
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. 47 affected files, 687 tests green; gates' affected tests green. List below.
- [x] The guide says how a caller passes a noun or a sentence to a shared helper. `src/i18n/README.md`, "Pass a noun or a sentence to a shared helper".
- [x] The Landed section reports: strings moved, tests edited, exemptions added, copy faults, and each edit made in a file another ticket owns.

## Landed

**Not verified**

- Nothing left unticked.

**Report**

- **Strings moved:** 141 `shared` keys. UI primitives (dialog close, breadcrumb picker, color picker, command palette, date-time field, progress, list-detail, mode select, multi-select, pagination, scroll marks, search clear), the confirm dialog, `SortableList`, `NeedsVersion`, the import summary and report, storage and file causes, the save, autosave, download and export failure toasts, View Details, and the Supporter Copy reasons and tip. `shared.buttons` holds Close, Cancel, Confirm, Back, Duplicate, Delete and Update once each.
- **API changes:** `ImportNoun` is the kind union; `importSummaryToast` and `importReportToast` take `lorebooks: number` in place of `extra` (Q1, Q2). The text constants of `saveFailureToast` and `supporterCopy` became call-time functions: `diskWriteCause()`, `supporterWorldTip()`; the rest are private (Q3).
- **Tests edited, with reason:**
  - Planned by Q3, literal English equal to the old constant: `saveFailureToast.test.ts`, `importFiles.test.ts` (`DISK_WRITE_CAUSE`), `GameplayContext.autosaveFailure.test.tsx`, `GameViewer.editorSaveError.test.tsx`, `WorldEditor.authoringTour.test.tsx`, `WorldEditor.autoSave.test.tsx`, `WorldEditor.saveErrors.test.tsx`.
  - `importFiles.test.ts`: the nouns became kinds (Q1). The two `extra` rows (`' and 2 dictionaries'`, `', 2 lorebooks'` on dictionaries) became lorebook rows on entities (Q2), each asserting the whole sentence.
  - `eslint.literal-guard.test.ts`: new rows for every new rule (each mutation-tested: removing the rule turns its row red), and narrowness rows. `withOn` now drops the repo config's guard blocks, because line 04 being on made three "covers X and not Y" rows see a second line; their assertions are unchanged.
- **Exemptions added** (`eslint.literal-guard.js`, Q5):
  - Object keys: `displayName`, `--*` custom properties (also as string keys), inline-style names (`cssText`, `display`, `width`, `minWidth`, `maxWidth`, `height`, `paddingLeft`, `transform`, `transition`, `outline`, `outlineOffset`, `animationDuration`). The plugin reads only an assigned property's name, so `el.style.width =` cannot be exempted by position; these keys also pass in object literals anywhere.
  - Attributes: `position`, `placement`, `aria-atomic`. A destructured layout prop's default (`variant`, `size`, `side`, `align`, `orientation`, `position`, `placement`, `mode`, `tone`).
  - Callees: `fieldPath`, `Object.getOwnPropertyDescriptor`. Element: `style`.
  - Word patterns: the class-list pattern takes arbitrary values with `(),&>+*=` and bare utilities after the first token (`flex`, `relative`, `hidden` …); a leading-dash token (`-my-4`, `-listbox`, `--panel-gutter`); one utility with an arbitrary value; a CSS function start (`var(`); a CSS length with a number (`200px`).
  - Event names: no word list. Each list got its event-map type, so the plugin's type check passes them.
  - Disable comments: the 7 old ones got reasons; 4 new ones with reasons: the ISO `T` separator in `date-time-field.tsx`, and three union-typed defaults the selectors cannot type-check (`linkToast` `level`, `multi-select` `priority`, `shielded-layer` `name`).
- **Edits in files another ticket owns:**
  - `src/components/modals/LoadGameDialog.tsx` (pilot): the `saveNoun` object and its reasoned disable went; calls pass `'save'`.
  - `src/views/MainMenu.tsx` (10): four noun objects went; calls pass kinds; the lorebook fragment became `lorebooks` (Q2); its stale comment went.
  - `src/lib/useLibraryLinking.tsx` (20): `IMPORT_NOUNS` went; the call passes `kind`.
  - `src/components/LibraryWorldCard.tsx` (05) and `src/components/design-system/PatreonMarkReference.tsx` (dev-only): `SUPPORTER_WORLD_TIP` → `supporterWorldTip()`.
- **Changes only to satisfy the guard,** behavior equal: `makeText` sets `displayName` by assignment; type notes in `button.tsx`, `useCollapsingSegments.ts`, `gesture-group.ts`, `tooltip.tsx`, `shielded-layer.ts` (`SHIELDED_EVENTS` → `shieldedEvents`); the multi-select `console.warn` text inlined; a `toastError` details template became a `join`.
- **Copy faults:**
  - `shared:pagination.label` `pagination`: lowercase.
  - `shared:multiSelect.addedOne`, `removed`, `triggerLabel`: `1 of 1 options selected`; no plural form.
  - `shared:import.cannotSave.save` `Formamorph cannot save the save.`: reads oddly.
  - `shared:saveFailure.downloadFailed` `Failed to download world`: no article, no period.
- **Known limits, left for their owners:**
  - `shared:import.imported.entityLorebooks` takes `{{lorebooks}}` from its own plural key (`2 lorebooks`), so one sentence can hold two counts. That is a counted phrase passed as a value, not a free fragment, and the one exception in this ticket.
  - `shared:saveFailure.spaceUsed` receives `formatModelSize()` output (`1.2 GB`), whose number does not take the region's format. The function is `src/lib/localModels.ts` (ticket 20).
  - `MainMenu.tsx` passes `the lorebook in ${fileName}` as a file name into `shared:import.couldNotImport` (ticket 10).
  - `new WrittenImportError('…')` messages are player text, but the `([A-Z]\w*)?Error` callee exempts them in every area. Areas that throw one should check by hand.
  - Several toasts join whole sentences with a space (`toastSaveFailure`, `toastDownloadFailure`, the import report's View Details message).

**For you**

- For you: open any confirm prompt and trigger one import error. Both must read as before.
