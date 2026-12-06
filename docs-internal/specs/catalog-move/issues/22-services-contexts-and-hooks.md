# 22: Services, Contexts And Hooks

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: The contexts write default names into worlds and saves. The words of stored names change source here, and a mistake reaches saved data.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the services, contexts and hooks folders, and the app's entry files outside every other ticket's folders.

Default names matter most here (Q8). List every default name the app writes into a world, a save, a preset or the Library, with the file that writes it. No migration and no shape change.

**Export-shape reminder for the landing message:** no shape changes; the words of a default name in an exported file can differ by UI Language.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. Guard line on with 0 findings; thrown messages searched by hand; namespaces by the site trace below.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. ESLint on the line's globs: 0 errors. The 26 old reasonless disables got reasons.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. JSX text (`AccountDeletionContext`), a prop and an expression (`AgeGateContext`), a handler toast (`DialogHostContext`), a plain module (`EventService`), an all-caps table row (`settingsDefaults`): each failed, each file restored.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. 131 files and 1,656 tests over services, contexts, hooks, the App shell tests, `src/i18n`, the guard and the site boundary; prepare runs the full gate list.
- [x] The prompt request test stays green. `src/views/GameViewer.uiLanguage.test.tsx` passed in the area run; no race seen.
- [x] A test pins that a world and a save created under the test language have the same shape as under English. `WorldStorageService.uiLanguage.test.ts` and `GameplayContext.uiLanguage.test.tsx`; both fail with the inline English put back (checked).
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. `src/i18n/README.md`: service fallbacks, a fallback name that also fills a stored field, error class names as fields, no `fixedEnglish` in a site file, the two new exemptions.

For you: create a new world and a new Library group. Each default name must read as before in English.

## Landed

**Rulings applied (spec session, 1 to 6):** client fallback sentences move, server sentences and codes stay (1); the site trace decides `shared` or `game` (2); default names come from the catalog at creation (3); log lines are written in the UI Language of the moment (4); fixed English for names and prompt values, getters for option labels (5); thrown messages a player reads move by hand (6).

**Export-shape reminder:** no shape change in worlds, saves, presets or the Library. The default names below and the save's log lines are written in the UI Language at creation, and never rewritten.

**Count.** The guard flagged 533 strings in 49 files when the line went on. 153 catalog strings moved (150 keys; three plural keys). The rest are ids, storage keys, query values and staff text, passed by two new rules, typed unions, class fields, six staff files by path, and reasoned disables.

**Strings moved,** by group:
- `shared.services.*` (83, in 14 groups): the fallback sentence of each player request, the `HostedStateError` default, the release-notes fallback, the world library notices and the thrown messages below.
- `shared.settingsOptions.*` (18) and `shared.settingsStore.*` (3): the option labels of `settingsDefaults` as getters; the `Custom` preset, the `Preset` and `Default` fallbacks.
- `game.gameLog.*` (17): the save, load and conversion toasts and log lines of `GameplayContext`.
- `game.accountDeletion`, `ageGate`, `privacyPolicy`, `communityCounts`, `dialogHost`, `libraryStore`, `worldEntry`, `updateChecker`, `dictionaryStore`, `statTemplates`, `corefContributions` (32). The age gate and privacy policy contexts read the `shared.services` sentence where the service has the same one, so it is translated once.

**Namespace trace (ruling 2).** An import walk from `site/` reaches `SettingsContext`, `settingsDefaults`, `PlaceholderStoreContext`, `PlacementLettersContext`, `userProfileStore`, `worldRecorder`, `useBackStop` and 20 services (`AgeGateService`, `AuthService`, `CorrectionService`, `DictionaryStorageService`, `EntityStorageService`, `EventService`, `FeedbackService`, `HostedStateService`, `LibraryStore`, `MessageService`, `ModelStorageService`, `PatreonService`, `PolicyService`, `ReportService`, `ReviewService`, `UpdateService`, `UserService`, `WorldStorageService`, `authRequest`, `responseError`). Those write `shared`. `StatTemplateStorageService`, `CorefContributionService` and every other context, hook and `App.tsx` write `game`. No worker reaches an owned file (walk from each worker entry).

**Default names moved (Q8),** each read once at creation:

| Name | Key | Written by |
|---|---|---|
| `Default` dictionary book | `game.dictionaryStore.defaultBookName` | `DictionaryStoreContext` (the reseed after the last book goes), `GameDataContext` (defensive seed) |
| `Custom` text-endpoint preset | `shared.settingsStore.customPresetName` | `SettingsContext`, the custom-endpoint migration |
| `Preset`, the name of an exported unnamed preset | `shared.settingsStore.unnamedPreset` | `SettingsContext`, `exportActivePreset` |
| `Default {{name}} world`, a seeded Library record's description | `shared.services.worlds.defaultWorldDescription` | `WorldStorageService.loadDefaultWorlds`. It writes on the first seed and on a bundle content change only, never on each start (checked: the hash gate). |
| `save`, a nameless save's name in the Save box | `game.gameLog.defaultSaveName` | `GameplayContext.loadGame`; the next save stores it |

**Q7 check for the log lines (ruling 4).** `logEntries` is read by `GamePanels` (the Logs tab), `GameViewer` (scroll) and the save. No prompt, summary or memory reads it, so no line is split.

**Staff text (Q9).** Whole files on `STAFF_ONLY`: `HostedAiAdminService`, `MailHistoryService`, `MailReportService`, `StorageReportService`, `AuditService`, `ServerSettingsService`. Proof: every importer is a `STAFF_ONLY` screen (`AdminPanelDialog`, `adminPanelTabs`, `AuditLogTab`, `HostedAiPanel`, `MailHistoryDialog`, `MailTab`, `ServerSettingsTab`, `StorageTab`, `UsageTab`), a dev sample, or `usageReport`/`storageReport`, which only `UsageTab`, `StorageTab` and the design-system showcase import. Per-call `staff-only text (Q9)` disables in mixed files: `UserService` (account moderation, 7), `ReviewService` (the review queue, 8; the author's own Withdraw of a pending update moved), `ReportService` (the queue and resolve, 2), `EventService` (the event form, 6), `MessageService` (the composer, 4), `PolicyService` (the policies tab, 2), `CorefContributionService` (the mentions queue, 3), `FeedbackService` (triage status, lock and delete, 3), `WorldStorageService` (listing moderation, 9; the author's add-on review decision moved).

**API changes:** `LIBRARY_BLOCKED_MESSAGE` became `libraryBlockedMessage()`. `PatreonService`'s request takes a method union; `CorrectionService.stringPath` takes a decision union. Four error classes set `name` as a class field.

**Edits in files another ticket owns:** none in source. The test `src/lib/worldLibrary.test.ts` (20's folder) asserts the English sentence where it imported `LIBRARY_BLOCKED_MESSAGE`.

**Tests edited:**
- `src/lib/worldLibrary.test.ts`: the imported constant became its English literal (ticket 04 ruling). Assertion unchanged.
- `eslint.literal-guard.test.ts`: the off-line row moved from `src/App.tsx` (now on) to `site/main.tsx`; pass rows for a prefixed storage key and query parameters; fail rows for a markdown sentence in underscores and a value set on a map.
- New: `WorldStorageService.uiLanguage.test.ts`, `GameplayContext.uiLanguage.test.tsx`, and the helper `src/test/shapeOf.ts`.

**Guard exemptions added** (`eslint.literal-guard.js`, each with test rows):
- Callee `(params|query|searchParams)\.set`: a request's query parameters.
- Word pattern `/^_[a-z][a-zA-Z0-9]*$/`: the suffix of a prefixed storage key (`${APP_ID}_revealFade`).
- `STAFF_ONLY`: the six staff services above.

**Thrown messages (ruling 6).** Moved by hand: `Use a password of at least 6 characters`, `Enter a valid email address` (`AuthService`); the three template-pack errors (`StatTemplateStorageService`); `The portrait of {{name}} rendered no image.` (`ModelStorageService`); `Invalid world data: missing required fields` and the four `You must be logged in to …` (`WorldStorageService`); the `HostedStateError` default. Also moved: `Not authenticated` (`AuthService` ×8, `PatreonError`): a session that loses its token mid-action shows it in a toast. Left as invariants: `World ID is required`, `Invalid world ID`, `Invalid world data format`, `Failed to get world data: …`, `Failed to set up database transaction: …`, `Object store not found`, `World not found` (a rejection value `WorldEntryContext` compares), `LibraryStore`'s `… not found`, `Invalid …: malformed data`, `Invalid …: missing required fields`, `… ID is required`, `Bundled Avatar fetch failed: …`, `GitHub responded …`, `Unexpected releases payload`, every `useX must be used within …`, the `AggregateError` detail under the default-worlds headline. Staff-only: `The server sent no content`, `The server sent no answer` (`ReviewService`), `The server sent no number for this setting`, `… no alert level …` (`ServerSettingsService`), `The server did not say when it was pinned`, `… what it saved` (`WorldStorageService`).

**Text that stayed English, with its owner:**
- The server's error sentences and codes: the server codes spec.
- `lib/defaultWorlds.ts` writes `Default ${name} world` into a seeded world's overview; `lib/blankWorld.ts` holds `New World`; `lib/libraryOrganization/operations.ts` holds the `New Group` series; `lib/imageEndpointPresets.ts` stores the image-endpoint preset `Default`: ticket 20.
- Fixed English by ruling 5: the AI Language default `English`, the image negative prompt and sampler defaults, the font names, the cache type labels, the Error Details field lines. These files reach the site, so they take reasoned disables instead of `fixedEnglish` (the site boundary test caps its module count).
- Dev-only: the dev page's `Loading…` fallback in `App.tsx`.

**Copy faults** (key, sentence, fault):
- `game.dialogHost.loggedOut`, `Logged out`: says "logged"; `game.privacyPolicy.signedOut` says "Signed out".
- `shared.services.worlds.signInToComment` and the three sibling keys, `You must be logged in to …`: "logged in", not "signed in".
- `game.gameLog.processingSave`, `Processing save file...`: three dots, not an ellipsis.
- `game.gameLog.converted`, `Old save format converted to new format successfully`: wordy; no end mark.
- `shared.services.worlds.failedFetchWorlds`, `Failed to fetch worlds` (also `failedFetchUserWorlds`, `failedFetchComments`, `auth.failedFetchUserProfile`): developer verb "fetch".
- `shared.services.worlds.authenticationRequired`, `Authentication required`, and `shared.services.auth.notAuthenticated`, `Not authenticated`: developer wording.
- `shared.services.*`: end marks differ: the `patreon` sentences end in a period, the other fallbacks do not.

**Not verified:** none.

**For you:**
- For you: create a new world and a new Library group. Each default name must read as before in English.
- Delete the last dictionary book in the Library's dictionary editor: the reseeded book reads `Default`.
