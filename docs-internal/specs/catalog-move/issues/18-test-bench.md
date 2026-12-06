# 18: Test Bench

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the Catalog Pilot's pattern. The unedited tests check the English and the guard checks for misses.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the Test Bench library folder.

Text that the Test Bench sends to a model stays fixed English (Q7).

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. The guard is clean on `src/lib/testBench`; a grep for display words under union types found none. `editor.bench`; `game.openingPick` for the one file the trace below reaches outside the editor gate.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. `npx eslint src/lib/testBench src/i18n/workerStart.ts src/components/editor/TestBench.tsx --report-unused-disable-directives`: 0 problems.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. Linted from memory (`ESLint.lintText`), so no file changed: plain-module return (`triggers.ts:513`), handler toast (`useTestBench.ts:351`), template in an expression (`rules.ts:2083`), object field (`rules.ts:2074`), all-caps constant (`triggers.ts:550`, `no-restricted-syntax`), default value (`scriptCheck.ts:94`, `no-restricted-syntax`), the `game` file (`openingPick.ts:43`). Each one failed and was named.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. 174 files, 2845 tests green on the branch; the gates' affected tests at prepare.
- [x] The prompt request test stays green. `GameViewer.uiLanguage.test.tsx`, in the 174-file run.
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. "Text in a worker" and five table rows in src/i18n/README.md, listed below.

For you: open the Test Bench and run one pass. Labels and results must read as before.

## Landed

**Strings moved:** 491 catalog strings, plural forms counted. 488 went to `editor.bench`: rules 384, scriptCheck 25, triggers 27, aiContext 19, webpFix 6, semantic 5, tabs 4, maskAspects 4, lens 3, missingSources 3, layeredSizes 2, and 6 shared at the group root. 3 went to `game.openingPick`.

**Namespace trace:** an import walk from `src/main.tsx` that stops at the World Editor, the managers, `src/components/editor/`, the Library's entity and dictionary editor modals and the dev screens reaches three owned files:
- `openingPick.ts` through `libraryGateInput` (main menu Library) and `codeWorldLookup` (the code area of the prompt editor): it writes `game`.
- `benchTabs.ts` through `surfaceLabels` (Formaquestion's prompt words): the labels stay `fixedEnglish`; the strip reads `benchTabLabel` (`editor`), and `benchTabs.test.ts` pins the two equal.
- `rules.ts` through `GameDataContext`, which calls `chipBearingTexts` only. That function reads no text: `chipOwners` now builds its finding items on demand, so nothing outside the editor gate reads `editor`.
- `triggers.ts` (`describeNearMiss`), `aiContext.ts`, `lens.ts` and `opening.ts` also render in the authoring tour's In Play pane, which only `WorldEditor` renders, behind the `editor` gate.

**Rulings applied (spec session):**
- T18-1 (user's pick, option A): the rule pass runs in the Bench worker, so the worker starts its own catalog. `src/i18n/workerStart.ts` starts the instance with English `shared`, `game` and `editor`. The page sends `uiLanguage` with each message; the worker handles one message at a time and awaits the language before it answers. A language with no catalog, or a failed chunk, answers in English. `useBenchPass` passes again when the UI Language changes, and the page-side findings (size, Layered sizes, mask shapes, sources) follow the switch through their memos; the script check's findings clear on a switch, as on an edit.
- Cost, measured on the minified production bundle in a Node vm (15-run medians): +297 KB of worker bundle, +2.7 ms of start (7.6 → 10.2 ms), about +0.8 MB of heap.
- T18-2: the seen record stores the UI Language (`language`, absent reads as English). Under another language a known finding is not new; the first pass answered in the new language re-baselines the known findings' wordings and the record's language. An unknown finding stays new. A known finding that the first answer lacks (a script check the switch cleared, a finding raised later) goes on the record's `relearn` list and takes its new wording, with no new mark, when it next appears. Cost: a real change that falls together with a language switch is missed once. This changes a localStorage record (`FORMAMORPH_benchFindingState`), not an export shape.
- T18-3: namespaces as traced above; `language: 'English'` in `opening.ts` (the narration prompt's language) is `fixedEnglish`.

**Visible change:**
- A list of three or more names in a finding gains the serial comma: `A, B, and C` (`listNames`, the keyword lists of the Triggers reasons, the duplicate-slot list). The "or" lists of pin winners and of unless-played entities read `A, B, or C`, where they were `A, B or C` and `A or B or C`; three weather kinds read `A, B, and C`, where they were `A and B and C`.
- Numbers in findings take the region's format: stat values, token counts, pick counts, image dimensions (`1,024×768`). Semantic scores keep two decimals through `formatNumber`.

**Tests edited:**
- `rules.test.ts`: two three-name assertions gain the serial comma (planned visible change, as ticket 13 ruled).
- `useBenchPass.test.ts`: the first-state assertion gains `language: null` (the hook's result has one more field); the fake worker records `uiLanguage`; one new test (a switch passes again and rewords the findings).
- `nonUiCatalogFiles.test.ts`: `workerStart.ts` joins the list of loaders it checks.
- `scripts/testSelection.mjs`: the new worker test joins `NEVER_SKIP`, because it bundles the worker from a path (`testSelection.test.mjs` requires it).
- New: `benchTabs.test.ts` row test (catalog label equals the fixed label); five tests in `useBenchFindings.test.ts` (the fifth: a known finding the switch did not see comes back known, and new once it really changes) (a switch marks nothing new before and after the pass answers; a real change after it is new; an unknown finding stays new; an English record writes nothing); `benchWorker.language.test.ts` (the built worker answers in English, in the test language, and in English for a language with no catalog).
- Each new guard was checked by putting its bug back: the lenient seen check, the re-baseline, the relearn list, the pass's language dependency and the worker's language wait each turned its test red.

**Guard exemptions added:** reasoned disables only, each for a non-text string: storage keys (`benchPlacement`, `downloadNote`, `lensStore` ×2, `seenState`, `useBenchTab`), the default tab id, region ids and a newline join (`triggers.ts`), prompt variable tokens (`aiContext.ts`, one block), a lore position id, severity and section ids of the out-of-band rule heads, `PIN_SOURCE_TABS` (one block), `SEVERITIES`, dedupe keys, a placement id, a developer error detail (`benchPass.ts`), and three `react-hooks/exhaustive-deps` disables for the UI Language in the page-side finding memos. No new path list or shared word.

**Other changes:**
- `TestBench.tsx` (ticket 13's file) reads its tab names through `withTabLabels(BENCH_TABS, benchTabLabel)`.
- `REASON_LABEL` keeps its shape with getters, so `TriggersInstrument` needs no edit.
- `scriptRef` takes the owner's name, not a preformatted ` of “…”`; `WORLD_SCRIPT_OWNER` became `worldScriptOwner()` (no reader outside the file).
- The `summary_one` forms of `editor.bench.rules.*` repeat the plural ("1 aliases …"). A headline shows only for two or more findings, so `_one` is unreachable: not a copy fault, noted for translators.
- Review: four standards findings stay as built because the guide prescribes them (a fixed-decimal score passed preformatted, a bare index placeholder, a separator key for a joined row, one key per list-length combination). `ChipOwner.section` is read by `blueprintChipFields`.

**Default names moved:** none. The area writes no name into stored data; `Untitled`, `Unnamed`, `This World`, `Untitled entry`, `Untitled location` and `None` are display fallbacks.

**Copy faults:**
- `editor.bench.scriptCheck.thenAlso` with `diary.also*` / `memory.also*`: "… can appear during play.. It also writes …": the joined sentence doubles the period when a diary and a memory sentence both follow.
- `editor.bench.scriptCheck.unknown.*`: "… Writes ignored: no placeholder is named “x”": no closing period.
- `editor.bench.rules.placeholderReferenceCycle.self`: "“X” references itself, so every chip of them shows nothing": "them" for one placeholder.
- `editor.bench.semantic.capped_one`: "… but only the closest 1 activate.": plural verb for one.
- `editor.bench.rules.traitRequirementGlobalSameOwner.summary` ("an entity's item") and `blueprintRefusedField.ownedTrait` ("{{owner}}'s {{trait}}"): straight apostrophes.
- `editor.bench.rules.*.message` with `“{{name}}”’s` (`entityLongDescriptionNoSummary`, `statDescriptorCoverageGap`, `dictionaryKeywordSubstring`, `worldOversizedImages`, `imageNotWebp`, `imageMislabeled`): a possessive after a closing quote, which other languages cannot form.
- `editor.bench.rules.weatherNotAllowed.*`, `weatherConditionNotAllowed.*`: "does not allow" where every other finding contracts ("doesn’t").
- `editor.bench.rules.*`: messages mix sentences with and without a closing period (`entityLocationOrphan.message` has none, `entityImagesAllHideable.message` has one; `layeredBottomEmpty.canHide` has none).
- `editor.bench.rules.aliasLowercaseNoTwin.message`: code upper-cases the alias's first letter, which is English casing (the alias is author text, so it may be right).

**Text that stayed English, with its owner:**
- Prompt text (Q7): `language: fixedEnglish('English')` in `opening.ts`; the `BENCH_TABS` labels the surface labels read; the prompt tokens in `aiContext.ts`.
- Ticket 20 (`src/lib/[a-l]*`): `imageFormatLabel` (`imageBytes.ts`), `formatBytes` and `describeKeptImages` (`imageOptim.ts`).
- Ticket 21 (`src/lib/[m-z]*`): `TIMING_LABEL` (`statCodeTiming.ts`), `WEATHER_LABELS` (`weather.ts`), `ruleText` / `rowText` (`traitGateLine.ts`), `describeThreshold` / `describeInThresholdUnits` (`statDescriptorGeometry.ts`), the pin row labels (`placeholderPins.ts`), `formatPublishBytes` (`publishLimits.ts`), `scriptLabel` (`scripts.ts`), `copyName` (`placeholderBlueprints.ts`), `openingLabel` (`openings.ts`), `labelPlaceholders` and `qualifiedPlaceholderName` fallbacks. Each reaches finding sentences as a value; `rules.ts` indexes `TIMING_LABEL` and `WEATHER_LABELS` by key, so those must stay indexable tables of getters.
- `scriptTwoWriters` names the written field by its code name (`value`, `min`): code, not text.

**Guide additions (src/i18n/README.md):** "Text in a worker" (the worker start, the language per message, the pass dependency, page memos, a stored record that compares text, the cost, the test); five table rows (a phrase spliced into several sentences, a noun phrase built once, sentences joined by a code mark, a clause picked by kind, a headline only shown for two or more); the namespace row for 18 with `openingPick.ts`.

**Not verified**
- Nothing unticked.
- The prompt request test is green, but its known race fired once: "are byte-equal to English with thinking mode off" failed in the third prepare's test gate (826 files under load). The test-language arm lacks the tool-capability probe body, as in ticket 16's note. It passes alone. Saved message: `ticket18-byte-equal-failure.txt` in the Catalog Move session notes folder. `selectionReplay.test.mjs` failed in the same run (a 13 s subprocess test) and passes alone.
- The first prepare's test gate lost one vitest fork to a native crash (exit `0xC0000409`) while it ran `Formaquestion.settings.test.tsx`. The file passes alone (14 tests); its imports reach this ticket only through the fixed `BENCH_TABS` labels.

**For you**
- Open the Test Bench and run one pass. Labels and results must read as before.
- In a world that has findings, mark them seen, switch the UI Language in the dev route and back: no finding comes back as new.
