# 20: Library Modules, A To L

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Library modules build text for the player and for prompts in the same file, for example weather names and rule lines. A wrong split changes model input, which only the byte-equal test shows.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the files directly in the library folder whose names start with A to L, in either case, except the files ticket 04 owns.

Most text here is not for the player. Sort each flagged string: player-facing (move), prompt copy (fixed English, marked), developer or protocol text (exempt by rule). A module outside React reads the shared catalog instance. A hand-joined list becomes a list format call.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. `game` and `editor`; `shared` only where a site page shows the text (ruling A, proof per file below). The guard lint of all 341 owned files is clean.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. Line 20 is `on: true`; the guard lint of the area is clean.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. Five forms (a plain return, a template, an all-caps table, a parameter default, a getter) in `codeSurface.ts`, `localModels.ts` and `editorMode.ts`; each failed and was named; files restored.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. Ticket gates green in 314.8 s: typecheck 65.8 s, changed-file lint 90.2 s, affected tests 950 files / 25,052 passed in 158.8 s. Each new pin fails when its catalog text drifts (80 failures across the 8 pin files; `bugDiagnostics` checked on its own).
- [x] The prompt request test stays green. `GameViewer.uiLanguage.test.tsx`: 3 passed, 10.5 s, first run.
- [x] The report gives the count of strings by sort: moved, prompt copy, exempt by rule. Landed, Count by sort.
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. `src/i18n/README.md`: site reach (ruling A), text a worker produces (ruling B), `ENGLISH_GUIDE`, linear word patterns, a default name at creation, a label row a prompt also reads, formatter twins, a parts label, a lead form, two-axis switches, a month and year, a test that resets modules.

For you: nothing to open. The guard and the tests cover this ticket.

## Landed

**Rulings applied (spec session, A to G):** `shared` only when a site page can show the text, errors that reach a site page through a service included (A); no catalog read in the JSON file worker: the page words worker text from a kind and values, and the worker keeps a fixed English developer message (B); `auditPresentation.ts` and `adminEvents.ts` join `STAFF_ONLY`, and `contentReports` moves its player labels while staff labels keep reasoned disables (C); a new path list `ENGLISH_GUIDE` holds `helpTopics.ts` (Q15) (D); `reasoningLevelLabel` and the `This world` fallback go to ticket 21 (E); the `NOT_WORDS` key pattern is rewritten to run in linear time (F, accepted); the AI Language suggestions stay fixed English, since prompt code compares them (G); an undo History label stays a phrase key plus a name through wrap keys (H).

**Count by sort.** The guard flagged 2,189 strings in 182 files when the line went on. Error sentences under the error-callee exemption, and zero-finding files that throw player errors (`ageGateAuthentication`, `avatarCrop`, `embeddingWorkerClient`, `layeredFlatten`), were found by hand.

| Sort | Count |
|---|---|
| Moved | About 818 catalog strings: 474 `game`, 194 `editor`, 150 `shared` (group counts; two groups gave approximate totals) |
| Prompt copy, fixed English | About 119 `fixedEnglish` marks (Action List told lines, clock prompt formatters, chip values `<INVENTORY>` and `<EFFECTS>`, the entity location request, the image tag prompt, fixed label twins for the surface labels, Error Details field lines, bundled world titles); 2 reasoned block disables (`COMMON_LANGUAGES`/`LANGUAGE_CODES`, `ROW_VERB`); `locationContext.ts` and `bridgeDescription.ts` by path (`PROMPT_COPY`) |
| Exempt by rule | About 200 reasoned disables (ids, CSS, storage and IndexedDB names, syntax node names, script paths, proper names, staff text, ticket 26 nouns); about 24 typed declarations and camelCase renames; storage keys written out as `FORMAMORPH_` literals (`canvasPrefs`, `gamePanelPrefs`); by path: `characterCandidates.ts` (54 flags), `componentTypeDecisions.ts` (24), `helpTopics.ts`, `accountAge.ts`, `auditPresentation.ts`, `adminEvents.ts` |

**Strings moved,** by group: `editor.editorHistoryLabels` (undo History actions and 61 field labels, 182), `game.codeCards` (65), `game.chipVocabulary` (22), `game.actionList` (18), `game.componentUpdates`, `game.localModels`, `game.gameClock`, `game.items`, `game.entityFile` (import errors), `game.dictionaryFile`, `game.libraryVrmDelete`, `game.libraryWriteBack`, `game.locationPresenceReasons`, `game.codeSurface` (access labels and sentences, 6), and one group per remaining module; `editor.entityPresenceCopy` (8), `editor.editorMode` (4); `shared.feedbackPresentation`, `shared.listingModeration`, `shared.listingAssociations`, `shared.listingChangelog`, `shared.listingFormat`, `shared.addonReview` (19), `shared.catalogKinds` (12), `shared.contentFormat` (9), `shared.contentReports` (8), `shared.communityStatusFacets` (5), `shared.ageGateAuthentication` (4), `shared.browseTabs`, `shared.contests`, `shared.clipboard`, `shared.anonymousLikes`, `shared.avatarCrop`, `shared.entityFile.portraitNotWebp`, `shared.entityVrmCarry`.

**`shared` files, with the site component that shows them (ruling A):**
- `addonReview`: `CommunityPage` → `CommunityBrowserHost` → `CommunityCreationsBrowser` → `ManageAddonsDialog`.
- `anonymousLikes`, `browseTabs`: `CommunityCreationsBrowser` on `/community`.
- `ageGateAuthentication`: `LoginPage`, `RegisterPage`, `SiteAgeGate` show `error.message`.
- `avatarCrop`: `AvatarCropDialog` reports `error.message`.
- `catalogKinds`: `KindArt` in `RemoteWorldCard` (`CommunityPage`); `UserCreationsTab` tab tips (`ProfilePage`).
- `clipboard`: `FeedbackPage` → `FeedbackThreadView` (staff Copy) → `copyWithToast`.
- `communityStatusFacets`: `CommunityFilterBar`. `contentReports`: `ReportDialog`. `contests`: `ContestBar`. All on `CommunityPage`.
- `contentFormat`, `entityFile` (`portraitNotWebp`), `entityVrmCarry` (`Avatar`): the site's device download (`useDeviceDownload`, `deviceDownloads: true`) runs `assertReadable` and `exportEntityCard`, and `toastError` shows on `CommunityPage`; a `game` key would write a raw key into a card made on the site.
- `bugDiagnostics` (`diagnosticLabel`): `FeedbackPage` → `FeedbackThreadView`; `FeedbackDialog`'s diagnostics panel.
- `feedbackPresentation`: `FeedbackPage` → `MyFeedbackSection`, `MyFeedbackTab` → `FeedbackList`, `FeedbackFilterRow`, `FeedbackStatusSelect`, `FeedbackDialog`, `FeedbackEditDialog`, `FeedbackThreadView`, `SimilarQuestions`.
- `listingAssociations`: `ListingCompatibleWorlds` in `RemoteWorldDetailsModal`. `listingChangelog`: `ChangelogEntryDialog` in `ChangelogPanel`. `listingFormat`: `RemoteWorldDetailsModal` → `NeedsVersion` subject.
- `listingModeration` (shared part): `ModerationMarker`, `UserCreationsTab`, `PendingUpdateTable`, `ChangelogPanel`.

**Site-reached `game` files, and why their text cannot show on the site:**
- A to B: `autosave` (GameplayContext writes the autosave, never on a site page); `bugDiagnostics`' report lines stay fixed English for staff (ticket 19's Error Details ruling); its panel labels moved (`diagnosticLabel`, `shared`).
- C: `chipVocabulary` (no site page renders a chip field); `choices` (prompt copy only).
- Co to D: `componentFileLinks` (the site's export path never takes the fallback); `componentUpdates` (`WorldUpdateReviewDialog` needs the local library); `contentLink` (no site reader); `defaultWorlds` (the site never seeds); `downloadBlob` (Android only).
- E: `editorFieldFocus`, `editorHistory`, `effects`, `effectsContext`, `endpointSamplers`, `endpointUrl`, `entityFollowing`, `entityKind`, `entityMatch`, `entityPresence`, `entityRelationships`, `errorDetails`, `extraParams` reach through `SettingsContext`, `version.ts`, `bugDiagnostics`, `AuthService` and the prompt modules; the site runs no turn, editor, AI request or Error Details dialog. It imports only the `DetailedError` class.
- F to J: `feedbackOpener` (only `ErrorDetailsDialog` calls it); `fetchCatalogContent` (no site page calls it); `imageSource`, `imageDrop` (`useRemoteImage` uses them for display only).
- L: `librarySources` (`LinkExplanation` and the Library pickers); `listingModeration`'s `publishedMessage` (only `PublishModal`).

**Worker handling (ruling B):**
- `backupIndex`: the worker throws `BackupNotJsonError` or `NotABackupError`; `createWorkerClient` keeps `name`, and `backup.ts` words it on the page (`backupFileProblem`).
- `contentFormat`: `NewerContentError`'s constructor message is fixed English; on the page its `message` is a getter over `newerContentMessage(kind)`. `importFiles.worldFileCause` reads `newerContentMessage('world')`, since the parse op gates only worlds.
- `imageBytes`: `WEB_LINK_ERROR` moved out (the image optimize worker loads the module) to `webLinkError()` in `imageSource`.
- `builtinPlaceholders`: `label` stays fixed English (the worker calls `builtinLabel`); screens read `builtinRowLabel(id)`.
- `entityKind.firstRoutine`: `Routine 1` stays fixed English, since the `version.ts` migration runs it in the worker; the page's creators (`blankWorld.newEntity`, `customPersona.withPersonaRole`) call `newFirstRoutine`, named by `routineName(1)` (Q8).
- `idb`: three developer fallbacks stay inline English. `embeddingWorkerClient` is the page-side client; the worker's own message passes through as sent.
- Worker-reached, no catalog function called there: `blankWorld`, `callerStack`, `catalogKinds`, `codeTreeNames`, `codeRenameChains`, `codeUses`, `contentLink`, `customPersona`, `defaultAvatar`, `effects`, `entityRelationships`, `gameClock`, `groupTree`, `items`, `locationCanvas`. `layeredFlatten` runs in the Test Bench worker, which has the catalog (ticket 18).

**API changes:**
- Became functions: `attachRefusalText(reason)`, `addressCapReached()`, `autosaveName(turn)`, `categoryLabel(category)`, `builtinHeading()`, `newWorldName()`, `newLocationName()`, `newEntityName()`, `newStatName()`, `newTraitName()`, `styleRowLabel()`, `noOwnersLabel()`, `worldScriptOwner()`, `facetLabel(facet, name)`, `unnamedEntity()`, `statusFacetLabel(facet)`, `contentLinkLabel(state)`, `pendingLinkLabel()`, `reportCategoryText(category)`, `knownInInfo()`, `pickedInFullScreenHelp()`, `routineMapHelp()`, `personaTargetLabel()`, `unknownTargetLabel()`, `webLinkError()`, `lockedLine()`, `notRecommendedLabel()`, `pendingReviewHint()`, `updatePendingHint()`, `heldChangeToast()`, `unnamedLocation()`, `accessLabel(access)`; the `chipVocabulary` axes, missing mark and holds label.
- Getter fields on kept constants: `KIND_LABELS`, `CONNECTION_STYLES`, `STAT_ROWS`, `EDITOR_MODE_DESCRIPTIONS`, `EDITOR_HIDDEN_NOTICE`, `KNOWN_IN_LABEL`, `PICK_MODE_HELP`, effect preset names, `ITEM_WHEN_LABEL`, `WHEN_EMPTY_LABEL`, the feedback tables and options, `ASSOCIATION_NOTES`, `MODERATION_LABELS`, `FIELD_LABELS`, `LINK_EXPLANATIONS`, `VRAM_TIERS`, `LOCAL_MODELS` notes, the leave prompts, `itemScriptTemplates` name and description, `defaultAvatar.fallbackName`, `builtinPlaceholders` hints.
- New: `builtinRowLabel`, `bodyName`, `backupFileProblem`, `untitledWorldName`, `newerContentMessage`, `routineName`, `storyTimeLabel`, `absoluteLabel`, `clockLabel`, `relativeLabel`, `stampPlainLabel`; fixed twins `FIXED_BROWSE_TAB_LABELS`, `FIXED_KIND_LABELS`, `FEEDBACK_BOARD_PROMPT_NAMES`, `ITEM_WHEN_PROMPT_LABEL`, `WHEN_EMPTY_PROMPT_LABEL`, `CLOSE_APP_TITLE`; `PresenceLine.shown`; `CodeSurface.kind: CodeSurfaceKind`.
- Shape and names: `StepLabelParts` has `action` in place of `verb` and `type`; `SLICE_TYPE_NAMES` removed (no reader); `blankEffect(name?)` and `presetEffect`'s optional `name` and `unit`; `applyAccess` keeps getter descriptors; renames `SIGNED_IN_FACETS` → `signedInFacets`, `REASONS` → `reasonOrder` (`likesMarker`).

**Edits in files another ticket owns** (the read only):
- 04: `importFiles.ts` (`newerContentMessage('world')`).
- 07: `UpdateAvailableDialog.tsx`, `WorldUpdateReviewDialog.tsx` (`contentLinkLabel`); `LocationModal.tsx` (`lockedLine`, `unnamedLocation`).
- 08: `LikePrompt.tsx` (`addressCapReached`); `GamePanels.tsx` (`clockLabel`, `absoluteLabel`); `LocationMap.tsx` (`unnamedLocation`).
- 10: `BackupRestoreDialog.tsx` (`categoryLabel`).
- 11: `FeedbackDialog.tsx`, `FeedbackThreadView.tsx` (`diagnosticLabel`), `CommunityCreationsBrowser.tsx` (`addressCapReached`), `CommunityFilterBar.tsx`, `ReportDialog.tsx`, `ListingCompatibleWorlds.tsx`, `ModerationMarker.tsx`, `ChangelogPanel.tsx`.
- 12: `EnterWorldLibrary.tsx` (`contentLinkLabel`).
- 13: `HistoryControls.tsx` (`StepRowLabel` reads `action`).
- 14, 15: `EntityPickCard.tsx`, `KnownInField.tsx`, `EntityRelationshipsField.tsx` (getter rows), `MediaSoundSlot.tsx`, `LocationCanvas.tsx`, `LocationManager.tsx`, `LocationEntitiesHere.tsx` (reads `shown`; its `capitalized` helper is gone, and the first reason's lead form carries the capital).
- 16: `codeCardView.ts` (`noOwnersLabel`, `accessLabel`, access sentences).
- 17: `authoringTour/steps.ts` (the `new*Name()` checks); `formaquestion/worldIndex.ts` (`*_PROMPT_LABEL` twins).
- 19: `surface/surfaceLabels.ts` (the fixed twins and `CLOSE_APP_TITLE`); `tools/toolScriptSurface.ts`, `tools/worldToolSurface.ts` (`kind:`).
- 21 (agreed): `statCodeSurface.ts` (one `kind:` per surface), `statCodeRename.ts`, `worldScripts.ts` (`worldScriptOwner`), `worldSearch.ts` (target labels), `locationSearch.ts` (`unnamedLocation`), `memoryView.ts` (`stampPlainLabel`), `useAttachmentIntake.ts` (`attachRefusalText`), `UtilityComponents.tsx` (`webLinkError`).
- Dev and test support: `HistoryControlsReference.tsx` (sample rows), `src/test/scriptSurface.ts` (`kind:`).

**Tests edited:**
- `Formaquestion.ask.test.tsx`, `GamePanels.attachments.test.tsx`, `autosave.test.ts`, `CommunityCreationsBrowser.pinnedReview.test.tsx`, `WorldEditor.authoringTour`, `.mobileFooter`, `.statDescriptorRename`, `.tourStats`, `.tourTraits`, `.tourEntities`, `.tourLocations.test.tsx`: an imported text constant became its English literal (ticket 04 ruling). Assertions unchanged.
- `contentLink.test.ts`: `CONTENT_LINK_LABELS.x` → `contentLinkLabel('x')`, same literals. `editorHelpCopy.test.ts`: `KNOWN_IN_INFO` → `knownInInfo()`.
- `editorHistory.test.ts`: label parts assert `action: 'Edit Stat'` for `verb` plus `type` (10 objects and the batch one); every flat-label assertion unchanged. `HistoryControlsReference.test.tsx`: looks for `Edit Entity` as one text node.
- `useRemoveEntity.test.tsx:54` (arrived with main during the rebase), `customPersona.test.ts:56-57`: expect the serial comma (`2 links, 1 trait, and 1 copy.`), the planned list format.
- `contentReports.test.ts:74`: `toMatch(/2000/)` → `toBe('Details are 2,000 characters at most.')`, stricter, planned number format.
- New pins (Q7), each failing when its catalog group drifts: `bugDiagnostics.test.ts` (checked by a drifted key), `actionList.test.ts`, `builtinPlaceholders.test.ts`, `browseTabs.test.ts` (new), `catalogKinds.test.ts`, `feedbackPresentation.test.ts`, `items.test.ts`, `gameClock.labels.test.ts` (new), `leavePrompts.test.ts` (new).
- `eslint.literal-guard.test.ts`: a row per new path (the eight files below) and "reads a long base64 value in linear time".
- `locationPresenceReasons.test.ts`: a new case that a lowercase Routine name leading the shown line takes a capital, as the reader's old `capitalized` did (fails without the fix, checked).
- No site boundary edit: the five files the account site imports (`errorDetails`, `bugDiagnostics`, `catalogKinds`, `feedbackPresentation`, `browseTabs`) keep their fixed English with reasoned disables, not `fixedEnglish`, per ticket 22's guide rule, so `site/bundleBoundary.test.ts` passes at its ceilings (88, 108).

**Guard exemptions added** (`eslint.literal-guard.js`):
- Line 20 `on: true`, its glob narrowed to `src/lib/[a-lA-L]*.{ts,tsx}`: the bare glob matched the JSON fixtures beside the modules, which a whole-repo lint then parsed as code.
- `NOT_WORDS` key pattern (F): the old `^[a-z][a-z0-9]*([A-Z.:_/-][a-zA-Z0-9]+)+$` backtracked exponentially on the 2 KB base64 font in `src/lib/introFont.ts`, and the type-aware lint of the area never finished (over an hour). The new `^[a-z][a-z0-9]*[A-Z.:_/-][a-zA-Z0-9]+([.:_/-][a-zA-Z0-9]+)*$` accepts the same strings: fuzzed against the old one on all 111,111,110 strings up to 8 characters over `aZ0.:_/- +`, 0 differences. The new test row fails at 55 s with the old pattern. Lint of the area now takes 19 to 36 s.
- `STAFF_ONLY` + `auditPresentation.ts` (reader `AuditLogTab`), `adminEvents.ts` (`EventFormDialog`, `EventsTab`, `PodiumDialog`), `accountAge.ts` (`LikersDialog`, `LinkedAccountsPanel`); every reader is already staff-only (C).
- `ENGLISH_GUIDE` (new) = `helpTopics.ts`: the bundled help topics (Q15, D).
- `ENGLISH_MODEL_DATA` + `characterCandidates.ts`: English name-detection word lists.
- `PROMPT_COPY` + `locationContext.ts` (AI context text; readers `chipValues`, `personaContext`, `liveScene`), `bridgeDescription.ts` (the description bridge prompt).
- `TEST_SUPPORT` + `componentTypeDecisions.ts`: only `componentTypeSnapshot.test.ts` imports it.

**Default names moved (Q8),** all read at creation, no shape change: `New World`, `A blank world ready for editing`, the seeded dictionary `Default`, the new Location, Entity, Stat and Trait names (`blankWorld`); `Default {{name}} world` (`defaultWorlds`); `Autosave`, `Autosave · Turn {{turn}}`; `Default Avatar`; `Imported Dictionary` (`dictionaryFile`, `lorebookImport`); `Imported Entry`; `Imported Character`; `{{name}} (Copy)` (`duplicateAfter`, `groupTree`, `items`); `Untitled world` (association names in exported files); `Untitled` (`librarySources`); `New Effect` and the 6 effect preset names; `Avatar` (`entityVrmCarry`, `shared`); `Routine {{n}}` (`routineList`, and the first Routine of a new entity through `newFirstRoutine`); image endpoint preset `Default`; `New Item`; `Layered Image`, `Layer`. Ticket 22's hand-offs (`Default {{name}} world`, `New World`, the preset `Default`) are among them; the `New Group` series is ticket 19's (`libraryOrganization`).

**Copy faults** (key — sentence — fault):
- Straight apostrophes where the guide uses ’: `game.avatarChanges.tip` (Avatar's), `game.actionAttachments.unreadable` (can't), `game.extraParams.protected` (can't), `game.entityFile.worldFile`, `saveFile`, `dictionaryFile`, `notFormamorphCard`, `notTavernJson`, `notAnyCard` (That's, isn't), `shared.feedbackPresentation.statuses.wontfix` (Won't Fix), `game.importReport.settingsDontApply` (don't).
- No closing period: `shared.avatarCrop.browserCannotPrepare`, `notAnImage`; `game.builtinPlaceholders.characterNameHint` (its sibling has one); `game.downloadBlob.couldNotRead`; `game.listingModeration.kinds.*.sent`, `.published`, `.updated`, `.sentWithEntry`; `shared.listingModeration.pendingReviewHint`, `updatePendingHint`, `heldChange`.
- `game.embeddingWorkerClient.*` — "Embedding worker error", "… could not be deserialized" — developer wording in a player error, no closing period.
- `shared.listingModeration.pendingReviewHint` — "Players can see it after a mod approves it" — "mod" beside "staff" elsewhere.
- Case: `shared.addonReview.anotherAuthor` — "Another author" — sentence case among Title Case fallbacks; `shared.feedbackPresentation.categories.*` — "Crash or freeze", "AI setup & models" — sentence case beside Title Case siblings; `game.librarySources.yourLibrary` — "Your library" — beside "Community Creations"; `game.codeCards.kinds.*` — "stat", "global trait" — lowercase while `scoped.blueprint.*` capitalizes Blueprint.
- `game.codeWorldLookup.missingStatChange.min`, `.max`, `.regen` — "Min a missing stat {{amount}}{{per}}" — a fallback noun dropped into a facet label.
- `game.codeCards.libraryPersonaNote` — "… through entities[...]" — code syntax inside a sentence.
- `game.editorScriptPrompts.show` — "Show: {{name}} ({{size}}, {{wrap}})" — raw script option ids.
- `game.lorebookImport.regexFlags` — "regex flags" — a lowercase description among SillyTavern ids.
- `editor.editorHistoryLabels.withName` — "{{action}} {{name}}", `withField` — "{{label}}: {{field}}" — note for translators: the action phrase cannot agree with the name (ruling H).
- `editor.editorHistoryLabels.*` — "Threshold Unit" — a field missing from the table shows its id in title case from code, in English.
- Plural forms English never shows: `game.gameClock.relative.aboutWeeksAgo_one`, `aboutMonthsAgo_one` (count is always 2 or more); `game.libraryVrmDelete.savesUse_one` (English shows `oneSaveUses`); `game.items.usesLeft` — "{{left}} of {{total}} uses" — no plural, `total` is 2 or more.

**Text that stayed English, with its owner:**
- Ticket 21: `actionList` option entry reads `from.name`/`to.name`; `mediaIndex.bodyMedia` (`bodyLabel`); `needsVersion`'s `KIND_NOUNS` and `needsVersionText`; `componentUpdates` shows `PLAYER_START_LABEL`, `rangeText`, `routineLabel`, `storedConditionText`, `ruleText`; `placeholderKindNoun` ids as the Kind row; `rowPerText`'s ` per minute`; `traitGates.clauseText` Requires clauses; `publishLimitRefusal` splices `KIND_LABELS[kind].one`; `previewTint`'s `EMPTY_MARK_LABEL`; `reasoningLevelLabel`; `useDownloadCoordinator`'s `This world`.
- Ticket 26: used-by nouns and clauses in `bodies.ts` and `currencyDeletes.ts` (reasoned disables name 26).
- Ticket 25: `contentLinkStatusLine`'s ` · `, `startsText`'s `\n  …`, the `fieldLabel` id fallback, `codeCards` Range value, signed amounts and Entries count, the ` ` and ` · ` joins in `gameClock` and `feedbackThreadText`.
- Ticket 08: `CONTINUE_CHOICE` (`choices.ts`) is prompt copy; its button label on screen is the same string.
- Ticket 17: the block disables in `src/lib/docs` stay.
- Prompt copy (Q7): `actionList` told lines, `builtinPlaceholders` labels and you/your/the player, the browse tab and kind twins, `bridgeDescription`, `locationContext`, `effectsContext`, `entityFollowing`, the relationship roster line, `gameClock` prompt formatters and clock formats, `inventoryContext`, `imagePrompt`, `items.slotRuleMark` and prompt label tables, `FEEDBACK_BOARD_PROMPT_NAMES`, `CLOSE_APP_TITLE`, `COMMON_LANGUAGES` and `languageDirective` (G), presence-reason fixed copies and `timeText`, `## Foreground Lore`.
- Staff (Q9): `bugDiagnostics` report lines (`DIAGNOSTIC_LABELS`, pinned equal to the panel labels) and platform names; `contentReports` target and outcome labels and `reportTargetTitle`; `feedbackThreadText`'s `Locked`; `likesMarker` labels; `REVIEW_TYPE_LABELS`, `waitedFor`, `JUDGING_APPROVAL_TOAST`, `rejectedUpdateTemplate`.
- Error Details field lines (ticket 19's Error Details ruling): `Caused by:`, `Failure i of n:`, `Stack:`, `Component stack:`, `Unhandled rejection`, `Unhandled error`.
- Q15 and proper names: bundled world titles, `Praline`, the `anatomyPreview` fixture playthrough, `LOCAL_MODELS` names and licenses, SillyTavern setting names and search aliases.
- Data: `entityMatch` self-intro regex and stopwords, `itemIcons` word lists.
- Developer text: the worker's backup messages, `BackupSyntaxError`, `no pass record for …`, `bundledWorldText`'s invariant, `Not a WebP image.`, `no desktop engine`, the embedding timeout, `Canvas 2D is unavailable.`, `idb` fallbacks, `firstRoutine`'s `Routine 1` in the worker's migration (B).

**Numbers left bare on purpose:** `Autosave · Turn {{turn}}`, `Day {{day}}, {{time}}`, `Routine {{n}}`, `Start {{n}} at {{place}}` hold an index, not a quantity (guide: a year or an id keeps a bare placeholder). `{{size}} GB` and `{{megabytes}} MB` take a value `formatNumber` formatted with fixed decimals (guide: fixed decimals pass a bare value).

**Visible English changes, planned:**
- Serial comma at 3 or more items through `formatList` conjunction (ticket 13 ruling): the `codeCards` Requires line (`a, b, and c` for `a and b and c`), `customPersona` `unmarkLine` and `deleteLine`, `libraryVrmDelete` names.
- Number format on quantities: `contentReports` `2000` → `2,000`; `listingChangelog` `4000` → `4,000`; `actionList` stat values and quantities, `actionAttachments` max, `formatPause` take `, number`.

**Open items for other tickets:**
- 21: delete the duplicate keys `game.chipVocabulary.format`, `formatSimple`, `formatMarkdown`, `formatXml`, `personaPlainText`, `namesPlainText` after switching the `chipVocabulary` reads to `game.promptVariables.*`; `actionList` `entryLine` → `booleanValueLabel(id)`; rule on `unnamedEntity()` passed into `traitGates.clauseText` (`Unnamed entity`, against its raw `this entity`); write the access sentences per `CodeSurface.kind` and delete `label`; `reasoningLevelLabel`; the `This world` fallback; after landing, readers in this ticket's files switch to `FIXED_SCRIPT_TIMING_NAMES`, `FIXED_WEATHER_NAMES`, `FIXED_PROMPT_LABELS`, and the fixed presence copy to fixed daypart names; `mediaIndex.bodyMedia` runs `bodyLabel` in the JSON worker (also inline `Cover Image`, `Backdrop`, `Map Background`): build from `bodyName`; `worldSearch.ts:553` and `placeholders.labelBuiltins` → `builtinRowLabel`.
- 25: a translated AI Language picker (catalog names shown, English name stored) (G); move ticket 17's `src/lib/docs` block disables into `ENGLISH_GUIDE`; the marks and joins above; the `listingFormat` `A required source` fallback needs two whole sentences in `NeedsVersion` (with 04).
- 26: the used-by nouns.
- 11: `FeedbackEditDialog.tsx:190` lowercases a catalog `.one`; `ContestBar` memoizes `contestSections` on `[contests]`, so `Current`/`Undated` keep the old language until a reload.
- 13: `HistoryPill` memoizes on `[steps]`, so History rows keep the old language until the next Step; `HistoryControls.tsx:128` has an unused disable (pre-existing).
- 08: a translated Continue button needs its own key and an id compare; `LocationMap.tsx` memoizes `unnamedLocation()` on `[locations, connections]`, so it keeps the old language until those change.
- 21: `routineList.nextRoutineName` compares `routineName(n)` (UI Language) with stored names, so a stored English `Routine 1` under another language does not block `Routine 1` in that language.
- 07: `UpdateAvailableDialog.tsx:132` has an unused disable (pre-existing, not added here).
- Optional guard keys: `region` (4 disables), a worker message's `op` (5); `effectsContext.ts`, `entityFollowing.ts` into `PROMPT_COPY`; `entityMatch.ts` into `ENGLISH_MODEL_DATA`.

**Finding (ruling A, not cut):** the account site's import graph pulls about 180 library files: `AuthService` → `errorDetails` → `bugDiagnostics` → `version.ts` (world migration), and `CommunityPage` → `CommunityBrowserHost`.

**Not verified:**
- The worker paths are judged by reading the call graph; no worker ran a moved function.

**For you**
- For you: nothing to open. The guard and the tests cover this ticket.
