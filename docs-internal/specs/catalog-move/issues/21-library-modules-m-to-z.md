# 21: Library Modules, M To Z

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Library modules build text for the player and for prompts in the same file, for example weather names and rule lines. A wrong split changes model input, which only the byte-equal test shows.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the files directly in the library folder whose names start with M to Z, in either case, except the files ticket 04 owns.

Most text here is not for the player. Sort each flagged string: player-facing (move), prompt copy (fixed English, marked), developer or protocol text (exempt by rule). A module outside React reads the shared catalog instance. A hand-joined list becomes a list format call.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker.
- [x] The prompt request test stays green.
- [x] The report gives the count of strings by sort: moved, prompt copy, exempt by rule.
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there.

For you: nothing to open. The guard and the tests cover this ticket.

## Landed

**Counts by sort** (the catalogs against main before this ticket; marks and disables net in non-test source):
- Moved: 1,523 keys added, 5 removed (`game` +1,340, `shared` +160, `editor` +23).
- Prompt copy: 146 new `fixedEnglish` marks, plus path-list entries `src/lib/{turnBanding,weatherPass,stagedPlanning}.ts` in `PROMPT_COPY` and `statCodeExecutor.ts` in `CODE_TEXT`.
- Exempt by rule: 452 reasoned disables; path-list entries `SAMPLE_WORLD` (`scriptTestSamples`, `revealTestScripts`, `markdownSample`, `previewValuePool`), `STAFF_ONLY` (`usageReport`, `storageReport`, `suspension`, `takedownNotice`), `TEST_SUPPORT` (`usernameRuleCases.json`), and the developer property names `code` and `detail`. After the rebase, the migration code that Library Migration ticket 07 added to `version.ts` (field names, the `WORLD_STEPS` notes) got reasoned disables.
- Catalog sizes: `game.json` 177,557 → 278,366 bytes; `shared.json` 71,638 → 81,440; `editor.json` 187,884 → 188,673.

**API changes:**
- Getter tables: `WEATHER_LABELS`, `SCRIPT_TIMING_LABEL`, `TIMING_SHORT`, `DAYPART_LABELS`, `PROMPT_GROUPS` labels, `PROMPT_LABELS`, `PROMPT_DESCRIPTIONS`, `SURFACE_LABELS`, `REQUEST_LABELS`, `WORLD_PROMPT_KIND_LABELS`, `REASONING_LEVEL_LABELS`.
- Fixed twins for prompt, script and help readers: `FIXED_WEATHER_NAMES`, `FIXED_SCRIPT_TIMING_NAMES`, `FIXED_DAYPART_NAMES`, `FIXED_PROMPT_LABELS`, `FIXED_SURFACE_LABELS`, `FIXED_HUB_LABEL`, `FIXED_OVERVIEW_LABEL`, `FIXED_REQUEST_LABELS`, pinned by `src/lib/fixedLabels.test.ts`.
- Constants that became functions: `hubLabel()`, `overviewLabel()`, `worldBreadcrumb()`, `globalBreadcrumb()`, `replaceCodeTitle()`, `replaceCodeDescription()`, `emptyMarkLabel()`, `goneName()`, `hiddenItemName()`, `worldNoModelHintText()`.
- New: `rowPerLabel(row)` (UI twin of the fixed `rowPerText`), `placeholderKindLabel(kind)`, `rangeText(range, asHours, names)`.
- Code report: `CodeText`, `uiCodeText()`, `englishCodeText()`; `codeDiagnostics` and `runTestCode` take `text`. `CodeSurface.label` is deleted; a finding names the script kind through one key per `CodeSurfaceKind` (`codeReport.analysis.notAvailable.*`). `CodeSurface.missingReturn` is a `boolean`; its sentence is `codeReport.analysis.missingReturn.stat` or `.tool`. `toolMissingReturn` is deleted.

**Edits in files another ticket owns:**
- 17: `helpCodeRider.ts`, `helpCodeTest.ts` read `FIXED_SCRIPT_TIMING_NAMES`; `helpCodeTestRun.ts` passes `englishCodeText()`.
- 20 (agreed): `codeSurface.ts` (`label` gone, `missingReturn` a flag); `actionList` Option line reads `booleanValueLabel`; `chipVocabulary` format axis reads `game.promptVariables.format.*`, and the duplicate `game.chipVocabulary.format`, `formatSimple`, `formatMarkdown`, `formatXml` are deleted (`personaPlainText` and `namesPlainText` had no duplicate and stay); `codeWorldLookup` shows Regen through `rowPerLabel`, and passes the raw name into `clauseText`, so an unnamed host reads as the clause's English `this entity` (ruling 7); `codeCards` Kind row reads `placeholderKindLabel`; `locationPresenceReasons.timeText` reads `FIXED_DAYPART_NAMES`; `worldSearch` matches `builtinRowLabel`; `surfaceLabels.ts` reads the FIXED twins.
- Tools area: `toolScriptSurface.ts`, `worldToolSurface.ts` lose `label` and set `missingReturn` as a flag.
- Readers of changed constants: `SettingsModal`, `PromptNavigationRail`, `PromptNavigationReference`, `glyphMap`, `aiStream` (Error Details reads `FIXED_REQUEST_LABELS`), `ToolsTab` and `WorldWeatherFields` (options built at render), `StatCodeTemplateDialog`, `PromptField`, `ChipOptionsDialog` (compares row ids), `modifierBreakdown`.

**Tests edited, with reasons** (none weaker):
- Removed constants → the same English literal: `RegisterPage`, `SignInDialog.username`, `UsernameRenameDialog`, `usernameRule`, `AuthService` (`USERNAME_RULE_HELP`, `USERNAME_TAKEN_MESSAGE`); `worldPublish` (`BUNDLED_WORLD_REFUSAL`); `StatManager.bodySliders`, `TraitManager.preview`, `TraitManager.sliderPins` (slider hints; `sliderPins` calls `worldNoModelHintText()`); `PromptField.preview` (`emptyMarkLabel()`); `SettingsModal.overview` and `.prompts` ('Overview', 'Anatomy').
- Ids in place of English: `stPersonaImport` reasons (`noName`, `noPersona`); `promptVariables` axis row (`statDetail`).
- `statCodeAnalysis.surface`: the test surface lost its own `label` and message, so it reads the Tool sentences; `missingReturn: false`.
- `textEndpointPresets`: mocks the i18n instance after `resetModules`, so the fresh module reads a started instance.
- `statDescriptorGeometry`: `of 9,999`; `SettingsModal.promptOptions`: `1,200 tok`, `1,600 tok`, `1,560 tok` (Q2 number format).
- `PodiumDialog`: `corrin, and Salt-Bright` (serial comma through `listNames`, planned).
- `bundleBoundary`: ceiling 56 → 57, the format module.
- `editorHelpCopy`: reads `onMapInfo()`.
- New: `codeReport.test.ts`, `fixedLabels.test.ts`, a literal guard row.

**Guard proof:** an inline return string, a template literal and a `label:` property put into `scripts.ts` drew three `i18next/no-literal-string` errors; the file was restored. `codeReport.test.ts`: reading the missing-return and unknown-name sentences through `i18n.t` fails the byte-equal cases; a one-space edit in `game.codeReport` fails the hash pin. Restored and checked.

**The code report guard:** every key under `game.codeReport` is help AI input. The byte-equal test covers findings with run lines, a missing return and an unknown name. The sha256 pin is `ced07414…e8472`.

**turnBanding:** joins `PROMPT_COPY`; its history assembly and stopwords reach prompts only.

**Default names moved (Q8, read at creation):** media fallback subjects (`Map`, `Cover`, `Body`, `Music`) and kind words; `{{name}} (Unique)`; `Layered Image`; the publish listing fallbacks (`Untitled World`, `Unnamed Character`, `Untitled Dictionary`, `Untitled Avatar`, `Untitled Prompt`, `Untitled Mascot`) and `By {{names}}.`; `New Group` (owned traits, stat groups); `Imported Preset`; `Imported Character`; the new Mask `{{subject}} Mask` and `{{name}} (Copy)`; `Value {{n}}`; `Untitled` in worldBundle and downloads; the nameless Library record names; the export file names; the stat descriptor default bands.

**Copy faults** (moved as they are):
- `game.statCodeTemplates.slotErrors.twoTypes` — `Slot "{{name}}" is declared as both {{first}} and {{second}}.` — shows raw slot type ids.
- `game.statCodeTemplates.slotErrors.unknownParamType` — "unknown Parameter type" — capitalization differs from `strayParam`.
- `game.statCodeVariableTree.empty.currenciesInWorld` — `No currencies in this world` — lowercase beside `No Effects in this world`.
- `game.promptPresetShare.droppedFields_one` — "unrecognized field(s) were ignored" — a "(s)" plural hack.
- `game.narrationRevealConfig.easing.*`, `direction.*`, `scaleMode.*` — sentence case beside title-case controls.
- `game.reasoningEffort.budgetReadoutTokens`, `roomReadout` — the "tok" abbreviation.
- `game.useComponentFileImport.addToWorldFailed` — straight quotes; its siblings use curly quotes.
- `shared.serverEvents.chipDaysLeft` — `{{days, number}}d` — a unit with no plural.
- `shared.useDownscalePrompt.scan.allLossless` — "{{count}} lossless image Downscale would shrink" — missing "that".
- `shared.useDownscalePrompt.*.someOfIt` — "{{n}} of it" — counts with no plural keys; reads wrong if reached.
- `game.useWorldExport.linkedImages_one` — "1 image as links … them" — plural words for one.
- `game.utilityComponents.uploadedAlt` — "Uploaded" — alt text that says nothing.
- `editor.worldSearch.customPrompt.*` — "Custom Prompt (Narration)" — never matched the field caption.

**Visible English changes, planned:** number format on quantities (token readouts `4,096`, `of 9,999`, `3,650`, code-report counts); the serial comma through `formatList` (`listNames`, `sourceChecks.requiresRemoved_other`, the skipped list).

**Text that stayed English, with its owner:**
- Ticket 26: the clause grammar of `traitGates` (block disable), `ownerName` `Persona`, `usedByText` and its callers, `openingCondition`'s `a missing Opening`.
- Ticket 25: the Avatar and `worldLibrary` error strings in `jsonFileWorker` (ruling 8).
- Prompt and script input (Q7): `statCodeExecutor` host error lines, template code and its comments, the World Tool templates' result text, `rowPerText`, `REASONING` fixed labels, the tool surfaces' `retired` sentences (read only on the Tool path, which the help AI never runs).
- Developer: completion `detail` type badges.
- Not in this ticket's files: `PLAYER_START_LABEL` in `src/types/world.ts` (shown by `componentUpdates`, `RoutineFields`, read by the help world index).
- Judgement: `mediaIndex` runs in the JSON file worker through `backupIndex.countWorldImages`. Its labels there read an unstarted instance, which returns an empty string; the count uses ids, values and budgets only, so no worker text reaches the page.
- Judgement: `routineList` new names skip both the UI Language `Routine N` and a stored English one.
- Judgement: Test Code's dropped-write lines are translated, while a Tool's Try It lines stay English (`droppedLine` diverges from `toolRunner`).
- Duplicate world prompt labels in `editor` and `game` stay: one per namespace reader.
