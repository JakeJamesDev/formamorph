# 13: World Editor Shell

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the Catalog Pilot's pattern. The unedited tests check the English and the guard checks for misses.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the World Editor view and the editor components folder.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. (Guard line on and clean; `editor` everywhere except `EditorSectionsBar`, which writes `game` by the render rule. Import trace below.)
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. (Changed-file lint gate green; every new disable carries a reason.)
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. (JSX text, expression, prop, handler and plain module, each linted as a stdin copy: `i18next/no-literal-string` named all five. No file was changed.)
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. (Affected-tests gate green, 792 files; list below.)
- [x] The prompt request test stays green. (`GameViewer.uiLanguage.test.tsx`, 3 of 3.)
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. (README: the gate rule for a group's files that another screen shows, `formatListParts`, a literal-union parameter passes the guard.)

For you: open a world in the World Editor and visit each tab. The shell, the tab names and the shared editor rows must read as before.

## Landed

**Strings moved:** 592 catalog strings in the `editor` namespace (43 groups, plural forms counted), plus one `game` key (`editorSectionsBar.sections`). Largest: CodeRenameOffer 62, EditorFindBar 54, RequirementClause about 50, TriggersInstrument about 50, OpeningInstrument about 45, RequirementRowsField about 40, IssuesInstrument about 35, WorldEditor 21.

**Rulings applied (spec session):**
- Q1: `EntityEditorModal` and `DictionaryEditorModal` wrap themselves in an `editor` gate. Import trace from `src/main.tsx` that stops at each editor gate and dev-only file reaches only three owned files: `EditorSectionsBar` (writes `game`), `connectionTravel` (the help world index reads its fixed English copy only) and `WorldEditor.tsx` (the gate itself). The shared test setup holds every namespace, so no test waits on the gate.
- Q2: `joinedList` goes through the new `formatListParts`, with a unit test (mutation-checked).
- P1: `DevEditorPrompts.tsx` is on `DEV_ONLY`.
- P2: `PANEL_TRAVEL_LABELS` keeps a `fixedEnglish` copy for the help world index; screens read `panelTravelLabels()`; `connectionTravel.test.ts` pins them equal.
- The World Editor's tab tables follow the UI Language (one memo keyed on mode and language).

**Visible change:** a list of three or more names through `joinedList` gains the serial comma: `A, B, and C` (TraitTree, WorldStatTree, BlueprintRefusalNotice). Triggers token counts and other numbers in moved sentences take the region's format (Q2).

**Tests edited:**
- `BlueprintRefusalNotice.test.tsx`, `TraitTree.test.tsx`: each three-name line gains the serial comma (planned visible change).
- `editorHelpCopy.test.ts`: eleven imported constants became getter calls (`distanceInfo()` and the like), so the test still checks the shipped text.
- `ImageTagsField.rules.test.tsx`, `WorldEditor.appBar.test.tsx`, `WorldEditor.saveErrors.test.tsx`: an imported constant became the English sentence as a literal (ticket 04 ruling).
- `eslint.literal-guard.test.ts`: the "file on an off line" sample moved from `WorldEditor.tsx` to `StatManager.tsx`, because line 13 is on. Tickets 14/15 move it again.
- New: `formatLocale.test.ts` case for `formatListParts`; `connectionTravel.test.ts`.

**Guard exemptions added:**
- `DEV_ONLY`: `src/components/editor/DevEditorPrompts.tsx`.
- Reasoned disables: Select sentinel and prefix values (`DaypartSelect`, `WeatherSelect`, `ItemConditionControls`, `OpeningPickSelect`, `TestBench`, `StatRowsEditor`); `fieldFrame(...)` history paths (`ConnectionFields` ×2, `PlaceholderPinRows`, `PlaceholderPinsSection`, `TravelHintPair`), since `fieldFrame` takes plain strings; `step="any"` (`SliderNumberRow`); `tourAnchor="save"` (`SaveSplitButton`); three tab ids and one route id in `WorldEditor.tsx`. Other ids pass by declared union types (`select(tab: RevealTab)`, `showTab`, `collapseFor`).
- `react-refresh/only-export-components` disables on the exported ⓘ getters that replaced string constants.

**Default names moved:** `editor.editorFindBar.newPlaceholderName` ("New Placeholder"), read at creation. `editor.worldEditor.thisWorld` ("This world") is the fallback world name passed to `useLibraryLinking`, which stores it in a link record. Fallback download names `Dictionary` and `Character` moved too.

**Copy faults:**
- `traitAvailabilityRule.modeLines.optional`: "The player chooses this trait": no closing period, unlike its siblings.
- `requirementClause.needsOwner.time` / `.weather` / `.opening` and the matching `gone.*`: "This time of day needs an owner." and the like read oddly (likely unreachable).
- `issuesInstrument.rulesChecked_one`: "{{count, number}} rules checked": plural noun for one, as before.
- `aiContextInstrument.turnFromHere`, `openingInstrument.turnOneAsTokens`, `openingInstrument.turnOneNoPersonaTokens`: "≈ ~" doubled before the number.
- `triggersInstrument.semanticNote.*`, "via …", "empty": lowercase fragments.
- `editorFindBar.skippedFieldChip` / `skippedFieldBlueprintChip`: "Skipped: {{field}} can’t hold a chip": no closing period.
- `editorFindBar.skippedRefused`: code lowercases the field label with `toLowerCase()`, which does not carry across languages.
- `hostGateField.entityEnabledInfo`: straight apostrophe in "it's"; the first line has no period.
- `requirementClause`: `capital()` upper-cases a subject's first letter to make the no-owner name, which is English-only casing.
- `worldEditor.thisWorld`: a fallback noun that `useLibraryLinking` places in its own sentences. Ticket 20 should make those whole sentences.
- `pinConflictNote.theTrait` / `theLocation` / `selfName`: noun phrases placed in `alsoPinnedBy`. They block article and gender agreement.

**Text that stayed English, with its owner:**
- Ticket 12: `WORLD_EDITOR_TABS` labels (`src/views/worldEditorTabs.ts`), in the Find bar breadcrumb.
- Ticket 15: `MediaHeader` `field="Publish Size"`; `MediaPicker.tsx:207` media nouns (`'Layered Image' | 'image' | 'sound'`), which `CodeRenameOffer` maps to kinds. Typing `useCodeRename`'s `noun?: string` in `src/lib/statCodeRename.ts` as that union would stop an unknown noun from falling back to "media entry".
- Ticket 15: `LocationConnections` aria-label `${partnerName}, ${travel}`.
- Ticket 18: `BENCH_TABS` labels; `lib/testBench/triggers.ts` (`REASON_LABEL`, `describeHitOrigin`, `describeNearMiss`, `messageCount`, `HISTORY_SEPARATOR`); `semantic.ts` `describeSemantic`; `rules` finding messages and headlines; `aiContext` block, destination and roster labels; `openingPick` labels; `lens.ts` `describeBrokenPin`.
- Tickets 19–21: `traitGates.ts` (`COMPARISON_WORDS`, `conditionClauses`, `flipped`); `traitGateLine.ts` rule text; `routineTime.ts` `DAYPART_LABELS`; `weather.ts` `WEATHER_LABELS`; `requirementSummary.ts` `joinAnd` (a hand-built "a, b, and c" in the requirement rows); `codeCards.ts:208` `TRAIT_MODE_LABEL`; `editorHistoryLabels.ts` (`joinLabelParts`, `stepLabelParts`); `worldSearch.ts` field and item labels and refusal reasons; `placeholderPins.ts` labels; `sourceChecks` `REPAIR_CHOICES`; `statContext` `statValueLabel`; `openingCondition` `openingNames`; `publishLimits` `formatPublishBytes`; `editorMode.ts` `EDITOR_MODE_DESCRIPTIONS`, `EDITOR_HIDDEN_NOTICE`.

**Guide correction (new evidence):** the README said a string passed to a function never passes by the parameter's type. The lint shows it does when the parameter is a union of literals (`navigateToBenchItem('locations', …)` passed before this ticket). The line now says so.

**Not verified:** nothing unticked.

**For you:**
- Open a world in the World Editor and visit each tab. The shell, the tab names and the shared editor rows must read as before.
- In the Library, open a character and a dictionary. Each editor opens as before, now behind the `editor` gate.
- A trait or stat refusal that names three uses now reads `A, B, and C`.
