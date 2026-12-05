# 10: Main Menu And Account

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the Catalog Pilot's pattern. The unedited tests check the English and the guard checks for misses.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the main menu view, and every file in the menu components folder except the files whose names start with `Publish`, `Podium`, `Feedback`, `EventsTab`, `MessagesTab` or `MentionsTab` (ticket 11).

**Staff screens stay English (Q9).** This ticket names each staff-only file of the folder, exempts it from the guard by path, and lists the paths in the report. A file that both staff and players see moves; its staff-only parts stay inline with a named exemption.

The main menu view is a shared file on the main checkout. The ticket runs in its own worktree, so the usual rebase applies.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. The guard's line passes on all of them; the six files the account site reaches write `shared`, the rest `game`.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. `npx eslint src/views/MainMenu.tsx src/components/menu` exits 0; the review gate's changed-file lint passed.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. JSX text (MainMenu Credits), expression (AuthModals `'User'`), prop (SignInDialog placeholder), handler (TermsTab toast), plain module (a sentence added to `profileMergeView.ts`: the area's plain modules hold ids only). Each failed with `i18next/no-literal-string` naming the string.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. 1,838 tests in the area, the site, the catalog and the guard; the affected-tests gate passed. One test edited, listed below.
- [x] The prompt request test stays green. `GameViewer.uiLanguage.test.tsx`, 3 of 3.
- [x] The report lists every staff-only path that was exempted, and how the ticket decided that only staff can open it. Below.
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. `src/i18n/README.md`: the site's new `shared` files, four rows in the sentence-parts table, the kind prop, and the staff-list rule.

## Landed

**Strings moved:** 401 (343 in `game`, 58 in `shared`; 415 keys with plural forms).

**Tests edited:**
- `eslint.literal-guard.test.ts`: line 10's sample covered file was `StorageTab.tsx`, which is now on the staff list. The sample is `SignInDialog.tsx`, and a new row proves `StorageTab.tsx` is outside the line.

**Guard exemptions added:**
- `STAFF_ONLY`, 29 paths (below).
- Reasoned disables: storage keys (MainMenu ×2, CudaNotice), tab, step and mode ids (`feedbackTabs`, `profileTabs`, `profileMergeView`, MyFeedbackSection, ProfileMergeHost, MainMenu prompt tab and layout ids), style values (AvatarCropDialog), attribute names (CudaNotice), a checkbox state (BackupRestoreDialog), dev-route samples (UnreadableWorldsDialog, MainMenu `Connect & Add`), side names (MainMenu), and the Admin Panel button label, "staff-only text (Q9)".
- `fixedEnglish`: `GitHub`, `GLB`, and the names in the footer (`Jake James`, `Formamorph`, `FieryLionite`).

**Staff-only paths** (`src/components/menu/`), each proven by its importers:
- `AdminPanelDialog.tsx`: MainMenu opens it only from the button behind `isAuthenticated && isStaff(currentUser)`, or the dev route.
- `adminPanelTabs.ts`, `moderationTabs.ts`, `policiesTabs.ts`: the panel's data; MainMenu imports only their types.
- `AuditLogTab`, `BroadcastsTab`, `MailTab`, `ManageUsersTab`, `ModerationTab`, `PoliciesTab`, `ServerSettingsTab`, `StorageTab`, `UsageTab`: rendered only by AdminPanelDialog (UsageTab also by MailTab, StorageTab, MailHistoryDialog; the design-system reference is dev-only).
- `AutoApprovedTab`, `ReportsTab`, `ReviewTab`: only in ModerationTab. `ReviewItemDialog`: only in ReviewTab. `HostedAiPanel`: only in ServerSettingsTab.
- `LinkedAccountsPanel`, `MailHistoryDialog`, `PauseAddressesDialog`, `PausedNetworksDialog`, `SentMessagesDialog`, `SuspendDialog`: only in ManageUsersTab (and DevPaneRoutes). `SentMessageList`: BroadcastsTab and SentMessagesDialog.
- `MessageComposerDialog`: ManageUsersTab, BroadcastsTab, `useReviewDecision` (ReviewTab, and the community browser's review group behind `viewerIsStaff`), and the community browser's quarantine and takedown notices, which open only after a staff action on someone else's listing (`mayModerate`).
- `EventFormDialog`: only EventsTab, an Admin Panel tab; New and Edit sit behind `viewerIsAdmin`.
- `SupporterOnlyCard`, `SupporterScheduleFields`: PublishModal shows them only when `showSupporterCard`, which requires `isAdmin`.

**Default names moved (Q8):** New Entity, New Dictionary (`game.mainMenu.newEntityName`, `newDictionaryName`), Uploaded World and Custom uploaded world, `{{name}} (Copy)` and World (Copy), Duplicated world.

**Shapes changed outside the owned files:**
- `CompatibleWorldsSection` takes `kind: CompatibleKind` in place of `noun`; `offersCompatibility` in `src/lib/usePublishLinks.ts` is a type guard; PublishModal's call passes `kind` (agreed with ticket 11; ticket 11 landed first, so this landing removes PublishModal's `const noun`, which then had no reader).
- `SkippedImport` gains `lorebook?: boolean` in `src/lib/importFiles.ts` (ticket 04's hand-off): the toast reads `shared.import.couldNotImportLorebook`.

**Copy faults:**
- `game.mainMenu.offlineDone_one`, "This world's 1 linked image are available offline.": verb agreement.
- `shared.import.lorebookIn`, "the lorebook in {{fileName}}": a lowercase fragment, kept as the View Details label the inline text had.
- `game.signIn.login` / `game.signIn.register`, "Login": a noun on a button that logs in.
- `game.backupRestore.saveBackup`, "Save backup": a button label not in title case.
- `game.notificationsTab.publishedOther`, "<user/> published a new {{kind}} <listing/>": shows a raw kind id for a kind the client does not know.

**Text that stayed English, with its owner:**
- `KIND_LABELS` (`src/lib/catalogKinds.ts`, ticket 20); this area no longer reads it.
- `SCRIPT_TIMING_LABEL` (`src/lib/scripts.ts`, ticket 21): the `{{timing}}` of `game.mainMenu.codeWorldHeader`.
- `promptKindsPhrase` and `WORLD_PROMPT_KIND_LABELS` (`src/lib/worldPrompt.ts`, ticket 21): the `{{prompts}}` of `game.mainMenu.worldUses` and the Custom Prompts tabs.
- `MAIN_MENU_CARD_OPTIONS` (`src/views/mainMenuTabs.ts`, ticket 12): the library tab labels.
- `CATEGORY_LABELS` (`src/lib/backup.ts`, ticket 20); the merge categories, items and reasons (`src/lib/profileMerge/`, ticket 19); `USERNAME_RULE_HELP` and `checkUsername` (`src/lib/usernameRule.ts`, ticket 21); `formatModelSize` (`src/lib/localModels.ts`, ticket 20); `DELETE_ENTITY_CONFIRM` (`src/components/library/`, ticket 12); `deleteModelDescription` (`src/lib/libraryVrmDelete.ts`, ticket 20).
- Server and author text: error messages a request returns, listing and world names.

### Not verified

- Nothing unticked.

### For you

- Open the main menu, sign in, and open Account Settings and Backup. Each must read as before.
