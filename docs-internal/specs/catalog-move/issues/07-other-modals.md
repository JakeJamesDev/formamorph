# 07: Other Modals

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the Catalog Pilot's pattern. The unedited tests check the English and the guard checks for misses.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** every file in the modals folder that ticket 06 does not own, except the Catalog Pilot's two files.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. `game`, 361 keys in 30 groups; spec review read the files for text the guard cannot see.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. `npx eslint src/components/modals`: 0 errors.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. JSX text (EditorModalShell), expression (EditorModalShell), prop (MenuModal placeholder), handler (StatCodeTemplateDialog toast), plain module (toolsView): 5 of 5 named, files restored byte for byte.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. Ticket gates green; the edits are listed below.
- [x] The prompt request test stays green. `src/views/GameViewer.uiLanguage.test.tsx`: 3 of 3.
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. `src/i18n/README.md`: exact-one key, colon labels, code syntax as a value, `Trans` tags, `formatList` `'unit'`, labels the help prompt reads, id arrays by type, disables on a JSX attribute.

For you: open the Memory Manager, an entity card and the update dialog. Each must read as before.

## Landed

- **Strings moved:** 361 English texts into 30 new `game` groups, from 33 files (the guard named 454 findings in 32 files). Tool edit tab labels follow the Q1 shape: `TOOL_EDIT_TABS` keeps `fixedEnglish` labels for the help prompt, screens read `toolEditTabLabel`, and `toolsView.test.ts` pins the two equal.
- **Visible change (Q2):** the Max Output readout groups digits (`4,096 tok`), and the memory editor's character count groups past 999.
- **Tests edited:**
  - `src/managers/editorHelpCopy.test.ts`: `SCRIPT_SLOTS_INFO` / `TOOL_SLOTS_INFO` became `scriptSlotsInfo()` / `toolSlotsInfo()`; the assertions are unchanged.
  - `eslint.literal-guard.test.ts`: the "file on an off line" fixture named `MenuModal.tsx`, whose line is now on; it names `src/views/WorldEditor.tsx` (line 13, off).
  - `src/managers/editorHelpCap.test.ts` and `src/test/helpLineScan.ts`: the help-line cap could not read a catalog key, so 4 moved hints read as unreadable. The scan now reads `t()`, `i18n.t()` and `Trans` keys from the English catalog (values count as one word, tags as their text, plurals by their longest form); new cases in `helpLineScan.test.ts`. The cap is unchanged. Tickets 13 to 15 get this for free.
  - Added: `toolsView.test.ts` (the Q1 pin).
- **Guard exemptions added** (disable comments, each with its reason): tab and filter ids (`toolsView`, `DictionaryEditorModal`, `EntityEditorModal`), fold-state keys (`stateFor`, 5), an entity field key, a class list prop, resize ids (`EditTextModal`), script code in built-in template bodies (4) and the slot syntax (`StatCodeTemplateDialog`), IndexedDB names (`dbUtils`, 4), a toast id (`hostedNotices`), an element id and the help tab id `Updates` (2) in the update dialogs, dev-only samples (`UpdateRequiredDialog`, `UsernameRenameDialog`). Three existing disables gained a reason. No list in `eslint.literal-guard.js` changed.
- **Default names moved (Q8):** `game:codeTemplates.copyName` `{{name}} Copy` (Duplicate, a stored template); `game:dictionaryEditor.untitledName` `Dictionary` and `game:entityEditor.untitledName` `Entity` (fallback titles and download file names); `game:menuModal.currentWorld` `Current World` (a display fallback only, never stored).
- **Server fault (Q3):** `game:updateRequired.featureNeedsVersion` / `featureNeedsNewer` place the server's `feature` word, from the client-update refusal body's `feature` field (read in `src/lib/clientIdentity.ts`), as sent: English, and its case is the server's. For the server codes spec.
- **Copy faults:**
  - `game:memoryManager.countAll_one` `{{count, number}} Total Memories`: singular keeps the plural noun; the seven filtered `count*_one` keys read `N of 1 Memories …` the same way.
  - `game:memoryManager.memoryRewriteFailed` `Could not rewrite that memory — try again in a moment.`: differs from its diary twin `Couldn't rewrite that entry. Try again in a moment.`
  - `game:locationModal.hiddenPlaces_one` `{{count, number}}<sr> place</sr>`: the screen-reader word sits beside the visible number with no space in the visible text.
  - `game:toolsView.summary.*NoParam` `Looks up entities by (no parameter) …`: a placeholder reads as prose.
  - `game:codeTemplates.paramTakenList` `“{{name}}” is a One of a List Parameter`: the type label reads oddly in a sentence.
  - `game:codeTemplates.saveFailed` / `deleteFailed` / `readFailed` `Couldn’t save: {{message}}`: they append a raw error message.
  - `game:updateRequired.downloadFailed` `The download failed`: no period.
  - `game:menuModal.saveExistsTitle` `Save already exists` and `game:menuModal.keepBoth` `Keep both`: sentence case on a title and a button.
  - `game:menuModal.saveNamePlaceholder` `Enter save name`: no article.
  - `game:updateAvailable.readingCopy` `Reading this copy`: a progress line with no ellipsis.
  - `game:dictionaryEditor.loadFailed` `Could not load dictionary.` and `game:entityEditor.loadFailed` `Could not load character.`: no article; the second says character on the entity screen.
  - `game:dictionaryEditor.addEntry` `Add entry` and `game:connectReferences.selectOne` `Select one`: sentence case on labels.
  - Straight `'` beside curly `“ ”` in one sentence: `game:worldUpdateReview.description`, `game:updateAvailable.keepMineHint`, `game:importComponent.offline`.
- **Numbers left bare on purpose:** `game:memoryManager.memoryNumber` `Memory {{number}}` and `game:memoryDiary.turnNumber` `Turn {{number}}` read as ordinals, like an id (guide: a value that is not a quantity keeps a bare placeholder).
- **Text that stays, with its owner:**
  - Ticket 06: `ToolEditor.tsx` `TAB_LABEL` still shows `TOOL_EDIT_TABS[].label` (now the fixed English copy) and should call `toolEditTabLabel`; `SamplerControl`'s `fallbackLabel` union `'Endpoint Default' | 'Endpoint Override'` is passed by `SettingsModal.tsx` and only picks a key now; `SETTINGS_COPY` / `REASONING_NOTES` in `PromptOptionFields`. Ticket 06 was told.
  - Ticket 21: `src/lib/memoryView.ts` (`MEMORY_FILTER_LABELS`, `CLEAR_PIN_LABEL`, `memorySentTip`; `MEMORY_FILTER_COUNT_LABELS` is unused by the modal now, still used by `MemoryPanel`), `src/lib/statCodeTemplates.ts` (timing labels, built-in template names, slot names, parse errors), `src/lib/statCodeTiming.ts` (`REPLACE_CODE_*`), `src/lib/traitGates.ts` (`WORLD_BREADCRUMB`), `src/lib/promptGroups.ts` (`OVERVIEW_LABEL`, `SURFACE_LABELS`), `src/lib/usernameRule.ts` (rule text; the site's `RenamePage` joins `USERNAME_RULE_INTRO` as this file did), `src/lib/noticesFormat.ts` (`PACKAGES_SECTION`).
  - Ticket 20: `src/lib/imageOptim.ts` `formatBytes` (passed in as `{{size}}`), `src/lib/componentUpdates.ts` (`CONTENT_LINK_LABELS`, action labels), `src/lib/catalogKinds.ts` (`KIND_LABELS`, passed as `{{library}}`), `src/lib/librarySources.ts` (author and source lines, `LINK_EXPLANATIONS`), `src/lib/locationCanvas.ts` (`UNNAMED_LOCATION`).
  - Ticket 19: `src/lib/hostedAi/hostedCopy.ts` (the hosted notices' text).
  - Ticket 08: `src/components/game/LockLineText.tsx` in the location list.
  - Ticket 05: `SupportersWall` `SUPPORTERS_THANKS` (05 moves it to `supportersThanks()`), and the list helpers' own sentences (`EmptyListHint`, `listEditorHooks` "No {noun} match", tree collapse). `DictionaryEditorModal` still passes them a translated noun (`game:dictionaryEditor.entriesNoun` `entries`); those helpers should take a kind.
  - English by ruling: the help topics' copy of "Nothing notable."; server error messages and the server's `feature` word.

**Not verified**

- Nothing in the player's view was opened in a browser; the English is checked by the existing tests and the review's line-by-line compare.

**For you**

- For you: open the Memory Manager, an entity card and the update dialog. Each must read as before.
