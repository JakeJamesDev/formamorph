# 19: Library Modules, Folders

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: These folders hold the turn pipeline and the AI request code. Most strings here are prompt text or protocol values, and a wrong move changes model input.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** every subfolder of the library folder that no other ticket owns. Tickets 16, 17 and 18 own theirs; the dev and dev fixture folders are exempt.

Most text here is not for the player. Sort each flagged string: player-facing (move), prompt copy (fixed English, marked), developer or protocol text (exempt by rule). Prefer one rule in the guard's config over many marks.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. `game`; `shared` for `hostedAi/unconfirmedCopy`, which the account site imports. Lint of the line's files is clean; the two reviews sampled the error sentences the callee rule hides.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. Changed-file lint gate green.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. Seven forms, each failed and restored: a toast argument, a template with a value, a plain module constant, an all-caps constant, a label table field, a default, a typed result field. The area has no JSX.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. Affected-tests gate green; 124 files of the area, 3,086 tests.
- [x] The prompt request test stays green. `GameViewer.uiLanguage.test.tsx` passed in each run.
- [x] The report gives the count of strings by sort: moved, prompt copy, exempt by rule. Landed, Count by sort.
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. `src/i18n/README.md`: the new rules and path lists, error messages by hand, id lists that define a union, and "A reason a script reads and a log line the player reads".

For you: nothing to open. The guard and the tests cover this ticket.

## Landed

**Rulings applied (spec session, A to G):** Logs-panel diagnostics move as whole sentences (A); text the model reads back stays fixed English (B); English-only model data is exempt by path (C); the surface labels are prompt copy, with a pin (D); test support, dev samples and the release-summary validator are exempt (E); Error Details field lines stay fixed English (F); the group names move at creation (G).

**Count by sort.** The guard flagged 1,532 strings in 110 files when the line went on; about 40 more error sentences sat under the error-callee exemption, and the move found them by hand.

| Sort | Count |
|---|---|
| Moved | 284 catalog strings (283 in `game`, 4 plural forms counted once; 1 in `shared`) |
| Prompt copy, fixed English | 200 flags by path (`PROMPT_COPY`: surface labels, the built-in Tools, the turn passes); 85 `fixedEnglish` marks (tool results and errors, the item description prompt, the inventory reply formats, `/no_think`, script refusal reasons, stat facet names, Error Details field lines) |
| Exempt by rule | 404 flags by path list (English model data 256, test support 71, code text 50, dev 11, staff 10, sample world 6); the rest are ids and protocol values that new rules, declared types, camelCase renames or 70 reasoned disables pass |

**Strings moved,** by group: `game.inventoryLog` (Logs lines of the inventory pass, the operations, grants, bodies; 89), `game.imageGen` (connection and server errors, 39), `game.toolScriptSurface`, `toolValidation`, `toolPack`, `worldTools`, `toolCallStatus` (code editor help, Tool checks and import warnings, 61), `game.aiRequest` (19), `game.hostedCopy` and `breakdownRollup` (35), `game.profileMergeCopy` (18), `game.characterMentions` (9), `game.supporterContent` (5), `game.libraryOrganization` (3), `game.statFacet`, `currencyWorth`, `updates`, `tts` (7), `shared.hostedAi.unconfirmedReason` (the account site imports it).

**API changes:** the exported text constants became call-time functions or getter fields: `hostedSupportLabel()`, `hostedSwitchBackLabel()`, `hostedUnconfirmedReason()`, `argsInfo()`, `toolMissingReturn()`, `presetScriptToolWarning()`, `newGroupName()` (with `newGroupNameNumbered()`), `breakdownGroups` (getter labels). `rejectedEndpointOverrideLabel` became `rejectedOverrideDisabledText` (one sentence per override). `Refusal` carries `why: RefusalWhy`; `refuse` takes a kind. New: `refusalReason`, `refusalLine`, `opLabel`, `facetLabel`.

**Edits in files another ticket owns** (the read only):
- `site/components/AllowanceSection.tsx` (23): reads `hostedUnconfirmedReason()`.
- `src/components/modals/hostedNotices.tsx` (07, landed): reads the two label functions; the Support action is built at the call.
- `src/components/modals/PresetShareDialogs.tsx` (07), `src/components/formaquestion/FormaquestionPromptsTab.tsx` (17, told; it left those lines alone), `src/lib/promptDownload.ts` (21): call `presetScriptToolWarning()`.
- `src/lib/scriptMoney.ts` (21): `refuse({ kind: 'noAmount', amount })`.

**Tests edited:**
- `hostedCopy.test.ts`, `operations.test.ts`, `PresetShareDialogs.test.tsx`, `promptDownload.test.ts`: an imported text constant became its English literal (ticket 04 ruling). Assertions unchanged.
- `breakdownRollup.test.ts`: `BREAKDOWN_GROUPS` → `breakdownGroups` (rename only).
- `surfaceLabels.test.ts`: a new case pins every label the file writes itself to an English catalog text (ruling D); 20 labels with no screen twin are listed by name. It fails when a pinned label drifts (checked by changing one).
- `scripts/testSelection.mjs`: `surfaceLabels.test.ts` joins `GRAPH_COVERED`, since it reads its own source file from disk; the selection test asked for it.
- `src/lib/inventory/fixedCopy.test.ts` (new, Q7 pins): each refusal kind's English log line equals the skip label and the script's fixed reason; each stat facet reads the same on screen and in the prompt. Both fail when the catalog drifts (checked).
- `eslint.literal-guard.test.ts`: rows for every new rule and path, plus narrowness rows (a sentence opening with `HTTP`, a word after an escape, a sentence opening with the storage-key prefix). Each of the 18 new rules turns its row red when removed.

**Guard exemptions added** (`eslint.literal-guard.js`):
- `PROMPT_COPY` + `src/lib/surface/surfaceLabels.ts` (read only by Formaquestion's surface hint), `src/lib/tools/{toolCatalog,rollTool}.ts` (built-in Tool definitions the model reads, B), `src/lib/turnPipeline/turnPasses.ts` (prompt assembly).
- `SAMPLE_WORLD` + `src/lib/tools/sampleToolSnapshot.ts`: the sample world behind Tool Try It.
- `ENGLISH_MODEL_DATA` (new): `src/lib/tts/{textCleanup,britishRules,homographs,textToPhonemes}.ts`, `src/lib/coref/{mentionReading,wordTokenizer,bpe,probePassage}.ts`: rules, word lists, tokenizers and probe text of the English-only speech and mention models (C).
- `CODE_TEXT` (new): `src/lib/tools/toolTextMigration.ts`: script code rewrites.
- `TEST_SUPPORT` (new, in the tests list): the turn pipeline's test inputs and fake ports, `src/lib/surface/surfaceReportChecks.ts`. Only tests import them.
- `DEV_ONLY` + `src/lib/hostedAi/devHostedSamples.ts`: its readers run only under `import.meta.env.DEV`.
- `STAFF_ONLY` + `src/lib/coref/contributionReview.ts`: its one reader is `MentionsTab`, already staff-only.
- Object keys `method`, `Authorization`, `cmd`, `required`; callee `DOMException`; class field `name` (an error class's name).
- Word patterns: `HTTP` alone, a `FORMAMORPH_` storage key, an `X-Formamorph-` header, a data URL's head, a template part of escapes only (`\n`, `\u0000`, read raw).
- 70 reasoned disables, all for ids, protocol words, CSS, sampler and node names, or prompt tokens; the InvokeAI graph builders and the release-summary validator are one block pair each. Two disables name another owner: the code surface's `label` noun (`'a Tool script'`, `'a World Tool script'`), which `statCodeAnalysis` puts in its own sentence.

**Default names moved (Q8):** `New Group`, `New Group {{number}}` (Library groups, at creation), `Group` (a stored group with no name, at repair). No shape change. The codec runs only on the page; no worker or site path reaches it.

**Copy faults** (key — sentence — fault):
- `game.hostedCopy.turnsLeft_one` — "About {{count, number}} turns left" — plural noun for one.
- `game.inventoryLog.*` — "Inventory (pass) skipped gain "Sword": …", "Item Instance {{instance}}" — developer wording and raw ids in a player panel; op words are the model's.
- `game.toolValidation.problem.*` — "it has no id" — lowercase clauses that `toolPack.skipped*` and `worldTools.dropped*` place as `{{reason}}`; `worldTools.dropped` joins them with "; " in code.
- `game.aiRequest.failed`, `game.imageGen.fetchImageFailed`, `game.imageGen.novelai.failed`, `game.supporterContent.*`, `game.characterMentions.*`, `game.aiRequest.cutThought*`, `game.toolScriptSurface.argsInfo`, `.globals.location`, several `game.hostedCopy.reasons.*` — no closing period; "Failed to …" openings.
- `game.imageGen.invokeai.generationFailedUnknown` — "…: unknown error" — lowercase tail.
- Straight apostrophes where the guide uses ’: `game.hostedCopy.reasons.*`, `game.aiRequest.unreachable`, `extraParamsError`, `imagesDropped`, `raiseMaxOutputHelp`, `game.imageGen.unreachable.*`, `comfyRefused`, `game.toolValidation.problem.notATool`, `game.inventoryLog.body.entity*`, `op.cantUse`, `op.cantGoIn`, `pass.notMoney`, `refusal.cantMake*`, `refusal.itemsCover`.
- `game.inventoryLog.body.none` — "Body: None" — a fallback word as a value of the sentence before the move; now whole keys, wording unchanged.
- `game.imageGen.invokeai.unreachableSetup` / `unreachableBrowserSetup` — "(Settings → How to Set Up)." — the hint inside the closing period.

**Text that stayed English, with its owner:**
- Ticket 21: `REQUEST_LABELS` (`promptGroups`), the prompt name in `breakdownRollup` rows and the `{{prompt}}` of the cut-thought errors; `statCodeAnalysis` sentences that take the code surface `label`; `modifierSettle`'s `sourceLabel` (`Effect X`, `Item X`) in the grants lines, and its log line that reads `FACET_LABEL` (switch to `facetLabel`); `traitSwitchLog`; `tierNotOpenMessage` (`supporterSchedule`); `ruleText` clauses (`traitGateLine`), so the equip refusal `… requires that …` stays fixed English and shows as `{{refusal}}` in `inventoryLog.op.requirement`; `scriptMoney`'s own refusals (a script API, fixed English); `statCodeSurface` infos.
- Ticket 20: `codeWorldLookup` reads `FACET_LABEL` on screen (switch to `facetLabel`); `CodeSurface.label` in `codeSurface.ts` should become a kind; `reasoningLevelLabel` in an Error Details field line.
- Prompt copy (Q7, Q15): tool results and errors the model reads (`toolRunner`, `toolLoop`, `toolScript`, `worldToolTry`, `DEFAULT_REPLY`), the built-in Tools, the item description prompt, the inventory reply formats, the surface labels.
- Proper names (`fixedEnglish`): NovelAI's model names in the Settings list (`Diffusion V3 (Anime)`), as NovelAI names them.
- Error Details field lines (ruling F): `Request:`, `Status:`, `Message:`, `Response:`, `Formamorph AI: <state>`; the slot-owner id `you` that the inventory lines name a place with.
- Ticket 21: `promptDownload.ts`'s `This listing is not a prompt preset.`
- Developer text: InvokeAI graph and protocol strings, the desktop bridge guards in `imageGen/desktop.ts` (only a desktop path calls them), internal invariants (`scramble.ts`, `desktop.ts` bridge guards, `No image in … response`), gesture debug reasons, release-summary validator messages.
- A worker reaches `toolValidation` and `worldTools` (the JSON file and Test Bench workers); a malformed Tool's reason is read there and dropped, so no text shows from a worker.

**Review fold-ins:** the review found four error sentences still inline under the error-callee exemption (the Tool pack's two file errors, the ComfyUI workflow JSON error, the empty-answer error); they moved. The `; ` between dropped World Tool reasons became a key (`worldTools.reasonSeparator`). A gain's quantity takes the number format. Indentation and one stacked doc comment were fixed. Kept as they are: HTTP status codes go in as bare `{{status}}` (a code, not a count); `goneLine` keeps a `default` that only an operation other than a gain could reach, which never happens; `surfaceLabels.test.ts` reads the source as text to find the labels the file writes itself.

**Not verified:** nothing left unticked.

**For you**
- For you: nothing to open. The guard and the tests cover this ticket.
