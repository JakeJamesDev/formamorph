# 25: Guard Everywhere

Status: ready-for-human
Blocked by: 05, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 26
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It changes the lint scope for the whole repo. A wrong scope turns every gate run red or lets inline text back in with no signal.

## What to build

The guard covers each whole surface, with no area list.

- Replace the per-ticket lines with the three surfaces: the game app, the account site, the Electron shell.
- Narrow the error-callee exemption so that the guard sees the message of an error class whose message the player reads (`WrittenImportError`). Move what it then finds.
- Move what the guard still finds. A file that no ticket owned is this ticket's.
- A UI Language change shows at once on every screen. Three screens memoize catalog text on their data only and keep the old language: the contest sections, the undo History rows, and the unnamed Location name on the map. Fix each one, and search for the same pattern in the rest of the three surfaces.
- A lazy namespace that fails to load does not show raw keys. The gate retries the load, then shows an error state with a retry control.
- Close the callback hole (ticket 24 finding). An exempt callee exempts every string under its call, the body of a callback included: with `on`, `once`, `off`, `get`, `has`, `delete` in the developer callees, `contents.on('x', () => dialog.showMessageBox(win, { title: 'Stopped Working' }))` lints clean. The same holds for a `.get(key, () => …)` factory and a `replace(re, () => '…')`. The exemption must cover the direct arguments of the call only, not a function body inside them. Then move what the guard finds in every area. A test row pins the handler case.
- A catalog test compares the named tags of every key between each language and English. A language that drops or misspells a tag fails it.
- The spec has a "Work that ticket NN left for its owners" block per ticket. Every line that names ticket 25 is this ticket's work.
- **Wait for Translation Corrections ticket 09** before the old check goes. That ticket moves its effort's screens from the old check's list to a line of its own in the guard. If the old check's list still holds an area, stop and report.
- Remove the old hardcoded-string check, its config, its fixtures and its guide section. Remove its dependency if nothing else uses it.
- Write the final exemption list into the spec: developer-only paths, staff-only paths, and each exemption rule with its reason.
- The guide describes one guard.

## Acceptance criteria

- [x] The lint passes on all three surfaces with no area list. The changed-file lint linted everything (config changed): green, 78.2 s.
- [x] A new file with inline text anywhere in the three surfaces fails the lint. Prove it in one place per surface, then remove the file. `src/guardProof.ts`, `site/guardProof.ts`, `electron/guardProof.cjs` each failed `i18next/no-literal-string`, then were removed; rows `covers a new file in …` pin it.
- [x] The old check is gone, and the lint and the changed-file lint run without it. Files deleted, `lint` is `eslint .`, `changedLint.mjs` runs ESLint only; both green.
- [x] The catalog test of each surface passes, and no key is unused. `src/i18n/catalog.test.ts`, 26 tests green.
- [x] A test changes the UI Language on each of the three memoized screens and reads the new language with no data change. It fails on the code before the fix. `ContestBar.language.test.tsx`, `HistoryPill.language.test.tsx`, `LocationMap.test.tsx` (a UI Language block); each went red with `i18n.language` removed from its memo. Ticket 26's four readers too (`TraitTree.gateMarks`, `EnterWorldFlow`, `GamePanels.language`, `useInPlayWorld.language`).
- [x] A test fails a lazy namespace load: the gate retries, and on a second failure it shows the error state and no raw key. `LazyNamespaces.test.tsx`: one failure then success (2 reads), two failures show the card and no key, Try Again loads; red with the retry removed.
- [x] The spec lists every exempt path and rule. The spec's "Guard exemptions (final, ticket 25)" section.
- [x] The whole-repo lint time before and after, from one session. `npx eslint .`: 88 s before, 73 s after.
- [x] The Landed section reports the strings this ticket moved and the files they were in. Below.

For you: nothing a player sees.

## Landed

**Guard.** `LITERAL_GUARD_AREAS` is gone. `LITERAL_GUARD_SURFACES` holds `src/**`, `site/**`, `electron/**`. The Translation Corrections line, the pilot and ticket lines 04 to 24 fold into the surfaces. The final exemption list is in the spec ("Guard exemptions"). The widened guard first found 171 strings in 29 files; the callback fix itself found 6 (in landed areas), plus 2 thrown messages of our own error classes.

- **Callback hole (Q4, user ruling: wrapper allowed).** `noLiteralStringRule` wraps the plugin's rule under its own name, runs it with no callee exemption, and drops a report whose string sits in an exempt call with no function between them. The guard's selectors use the same narrowing (`:not(<call> :function *)`). Rows: `contents.on(… () => dialog.showMessageBox(…{ title }))`, `app.once`, a `.get(key, () => …)` factory, a `replace` callback, a listener body. The plain plugin fails these 5 rows. For the record (Q4): dropping `on/once/off/get/has/delete` from the callees instead flags 99 more strings (event names, lookup keys) and still misses the 6.
- **Error callee (Q3).** Only the built-in errors pass (`Error`, `TypeError`, `RangeError`, `SyntaxError`, `ReferenceError`, `AggregateError`) and `DOMException`. `new WrittenImportError('…')` fails (row; the old pattern passes it). `BackupSyntaxError`/`BackupShapeError` join the callees by name: their reader shows a catalog sentence per class.
- **Old check removed.** `scripts/hardcodedStrings.mjs`, its test and fixtures, `i18next.config.mjs`, the `lint` script's second step, `changedLint.mjs`'s second pass, the test selection entry, the guide section. Its list was empty (Translation Corrections ticket 09 landed). `i18next-cli` left `package.json` and the lockfile (`--package-lock-only`; the shared `node_modules` keeps the folder until the next install). Nothing else imported it.
- **Lint time, whole repo (`npx eslint .`, this session, one run each):** before 88 s, after 73 s.

**Strings moved, with their files.**
- `src/lib/aiRequest/aiStream.ts`: `Formamorph AI stopped the reply` → `game.aiRequest.hostedStopped`; `Response has no body to stream` → `game.aiRequest.noBody` (an AiStreamError message the toast shows).
- `src/lib/createWorkerClient.ts`: `Worker failed to load`, `Worker message could not be deserialized` → `shared.workerClient.*` (a request's rejection a toast can show; the site reaches the file).
- `src/types/world.ts`: `Player's Starting Location` → `game.locationCanvas.playerStartLabel`, read by `componentUpdates.ts` and `RoutineFields.tsx` through `playerStartLabel()`. The help world index keeps a fixed copy in `worldIndex.ts`, pinned equal by a test.
- `src/lib/worldVrmStore.ts`: the default Avatar name `Avatar` → `game.worldVrmStore.defaultName` at a page creation (`AvatarStore.tsx`, `useImportMedia.tsx`, Q8). The legacy migration (`legacyVrm.ts`, also in the JSON file worker) keeps fixed English.
- `src/components/game/ChatChoices.tsx`, `ChoiceRows.tsx`: the Continue choice's label → `play.choices.continueStory`; the staged text stays the fixed English prompt copy. ChatChoices finds the choice by its index, not its text (Q5): the choice has no id, and its index is fixed after the model's choices. The label shows in the UI Language while the row streams in too (`ChoiceRows.reveal.test.tsx`, red with the English shown).
- `src/lib/listingFormat.ts`: the `A required source` fallback → two whole keys, `shared.needsVersionLib.requiredSourceRequires` ("A required source: Requires {{release}}") and `requiredSourceUpdate`, read by `requiredSourceText` in `needsVersion.ts` when `NeedsVersion` gets `unnamedSource`; `shared.listingFormat.requiredSource` is deleted. English is equal.
- `src/components/formaquestion/FormaquestionAiContext.tsx`: the raw intent id and world kind id → `intentLabel` (moved from `ToolsTab.tsx` to `src/lib/formaquestion/intents.ts`) and `worldKindLabel`.
- New text: `game.textLoadFailed.{title,body,tryAgain}` for the error card.

**Fixed English, marked.** `imageGen/http.ts` no-response details; `aiStream.ts` `Code:`/`Message:` detail lines; `errorDetails.ts` `Caused by`, `Failure i of n`, `Stack:`; `bugDiagnostics.ts` platform names (these were reasoned disables "the site imports this file"). Four more disables kept their rule but dropped that now-false clause from their reason: `browseTabs.ts`, `catalogKinds.ts`, `feedbackPresentation.ts`, `bugDiagnostics.ts` (the report labels).

**Exemptions added.** Path lists: `CATALOG_CODE` (Q2: read each file, no sentence), `ENGLISH_GUIDE` + `src/lib/docs/{docsChecks,changelogSlice}.ts` (35 disables removed), `PROMPT_COPY` + `effectsContext`, `entityFollowing`, `ENGLISH_MODEL_DATA` + `entityMatch` (6 disables removed). Keys: `op`, `region` (10 disables removed), `attributeFilter`, `animationDelay`, `borderColor`. Attribute: `preserveAspectRatio`. Word pattern: a theme color (`hsl(var(--x))`, `color-mix(in …)`), linear-time row. Each has a test row.

**Reasoned disables added.** `aiStream.ts` (a debug event's error), `placeholders.ts` ×2 (placeholder tokens), `statCodeTemplates.ts` (script code), `builtinPlaceholders.ts` ×2 (regex group names), `electron/llmEngine.cjs` (an HTTP method and route), `types/feedback.ts` (one pair: id lists that define unions), `types/world.ts` (`@playerStart`, a stored place id), `seasonal/SeasonCap.tsx` (one pair) and `seasonal/firs.ts` (SVG path commands), `FeedbackEditDialog.tsx` (staff-only nouns, Q9). `worldLibrary.ts`: its "ticket 25 decides" disable now gives ruling B (a developer fallback for a browser error with no message).

**Memoized screens.** `ContestBar`, `HistoryPill` and `LocationMap` key their memo on `i18n.language`. Search for the pattern: `WorldEditor.tsx`'s tab names (ticket 12 note) already follow the language; no other memo of catalog text on data alone was found by grep of `useMemo` beside `i18n.t`/`t(` reads in the surfaces. Ticket 26's four readers have tests too.

**Lazy namespace.** `useLazyNamespaces` returns `loading | ready | failed`. A failed load reloads once by itself (`reloadResources` for English and the UI Language, since i18next keeps a failed state); a second failure shows `TextLoadFailedCard` (Panel Crash Card composition, Q1) with **Try Again**. "Screen" is not in the copy: the gates are the game view, the World Editor, the Settings window and the Library's editor dialogs. The help window's gate sits beside every screen, so it takes `hideOnFailure` and shows nothing (row: red with the prop ignored). Dev route: `#dev?modal=textLoadFailed`.

**Tag parity.** `tagMismatches` in `src/test/catalogCheck.ts`; `catalog.test.ts` compares every translated file under `locales/` and `testLocales/` (4 `qaa` files) and the generated test language with English. Rows: a dropped, a misspelled, a dropped closing and a dropped self-closing tag fail; reordered tags and an extra plural form pass.

**Q5 findings.** `FeedbackEditDialog.tsx`'s move warning is staff text (Q9), so it reads its own English nouns (`a bug report`, `a suggestion`, `a question`) instead of lowercasing a catalog `.one`. The Continue button: above. The two unused disables (`HistoryControls.tsx:128`, `UpdateAvailableDialog.tsx:132`) are removed.

**Spec lines that named ticket 25, ruled or reported (Q6 for marks).**
- `PanelShell`'s `button[aria-label="View full screen"]` → `button[data-view-fullscreen]`, set on the preset header's, Tools tab's and Request Anatomy's buttons. No element is found by an English label (grep of selectors). The mascot tab test pins focus return.
- CodeMirror's built-in phrases (lint and autocomplete chrome): not routed. Reported for a later change: it needs `EditorState.phrases` per UI Language in each editor setup.
- Marks with no letters between two values stay in code (Q6): `{a} — {b}` (ConnectionInspector), ` › ` breadcrumbs (LocationCanvas, AskParts tip, AI Context lists), ` · ` (layerNames, AI Context Search block, contentLinkStatusLine, gameClock, feedbackThreadText), `startsText`'s `\n  …`, the code card Range's ` – `.
- Counts outside a sentence (Q6): `DictionaryTree`'s `({n})` and `enabled/total` and the code cards' amounts, Range bounds and Entries count take `formatNumber` (a lorebook and a stat value pass 1,000). Signed amounts go through the same `amount`.
- The connection aria-label and the library add-row and URL-field nouns: already whole keys per kind (tickets 14 and 15 landed them).
- `fieldLabel`'s id fallback (`listingModeration.ts`): an unknown server field shows its id; no key can name an unknown field. Stays; a server codes spec item.
- AI Language suggestions: stay fixed English (Q7). A picker that shows catalog names and stores the English one is a later change.
- `fixedEnglish` in site-imported files: ruled it can reach the site (an identity function with no imports); the site caps rise by one (account 89, feedback route 109).
- `{name} is blocked`, the shell's packaged test languages, the site's static description, the site catalog's size: ruled in the spec's exemption list. Eager sizes (bytes / gzip): `shared` 81,566 / 18,835, `game` 292,319 / 71,969, `errors` 3,813 / 1,180; lazy `play` 21,969, `editor` 188,673, `settings` 58,600, `help` 31,796; `site` 10,306 / 3,201. The largest eager group is `game.statCodeSurface` (33.8 KB), which only code editors read: it could move behind the `editor` gate, but the code area also renders in Settings and the main menu, so it needs a ruling.
- Optional guard keys `region` and `op`: done. Three path list entries: done.

**Tests edited, with the reason.** `eslint.literal-guard.test.ts`: the area-list rows become surface rows (a new file in each surface fails; the old "off line" rows have no meaning); new rows for every exemption above. `site/bundleBoundary.test.ts`: the two caps rise by one for `fixedEnglish`. `LocationMap.test.tsx`, `TraitTree.gateMarks.test.tsx`, `EnterWorldFlow.test.tsx`: a UI Language block added. `Formaquestion.aiContext.test.tsx` (`Help` → `How-to`) and `Formaquestion.worldSource.test.tsx` (`entity` → `Entity`): the AI Context shows labels, not ids (spec line 123). `DictionaryTree.test.tsx` (`1000/1000` → `1,000/1,000`): the number format (Q2, Q6). No assertion weakened. Deleted with the old check: `scripts/hardcodedStrings.test.ts`.
- `src/components/seasonal/BallDrop.tsx` (New Year ticket 03, landed during this ticket): its transition and safe-area transform strings move inline under the style object's `transition` and `transform` keys; same values.

**Copy faults.**
- `game.aiRequest.noBody`: "Response has no body to stream": developer wording a player can read.
- `play.choices.continueStory`: "[Continue the Story]": brackets in a button label.
- `shared.workerClient.unreadableMessage`: "Worker message could not be deserialized" and `failedToLoad`: developer wording a player can read.
- `game.toolsTab.intentChat` etc. now also label the AI Context's intent line ("Small talk" where it showed "Chat"): a planned visible change (spec line 123). The keys keep their `toolsTab` names.

**Not fixed, named.**
- 52 more unused guard disables (warnings), in `src/views/MainMenu.tsx` (5), `src/components/modals/StatCodeTemplateDialog.tsx` (4), `src/components/EntityPlaceholderArt.tsx` (4), `src/views/CommunityCreationsBrowser.tsx` (2), `src/components/menu/CudaNotice.tsx` (2), `src/lib/canvasEdges.ts` (2), `src/lib/testBench/{lensStore,rules}.ts` (2 each), and one each in `IntroSequence`, `RevealAnimationDemo`, `TransitionControls`, `WorldCardShell`, `game/{PanelRail,WeatherBackground,demoAISeen,modifierCallouts}`, `modals/{HostedPresetStatus,ImageSetupGuide,ToolEditor,hostedNotices,toolsView}`, `lib/{blobHash,bundledFingerprint,chanceColor,itemScriptTemplates,shippedWorld,useAnchorCovered,windowChrome}`, `lib/coref/corefModelStore`, `lib/tools/toolPack`, `lib/testBench/{benchPlacement,downloadNote,seenState,triggers,useBenchTab}`, `managers/{CanvasKey,LocationCanvas}`.
- `GamePanels`' `i18n.language` dependency is backed up by `useInPlayWorld`'s: its test goes red only with both removed.
- The guard's selector form of the narrowed callee rule (`:not(<call> :function *)`) also un-exempts an exempt call nested in a callback of another exempt call, inside the three hidden scopes only (all-caps names, defaults, native attributes). No hit today.
- `TextLoadFailedCard` repeats `PanelCrashCard`'s shell markup; a shared shell would remove the copy.
- Ticket 03 of New Year Menu landed on main during this ticket; its `BallDrop.tsx` style strings are fixed in this landing if the rebase shows them.

**Not verified.** Every criterion is ticked. Nothing ran in a packaged desktop build or on a real failed chunk download.

**For you.**
- Nothing a player sees (the ticket's line), apart from the card below.
- The error card a screen group shows when its text fails to load twice: `.scratch/catalog-move-25/frames/text-load-failed.jpg` (`#dev?modal=textLoadFailed`). Check the copy and the composition.
