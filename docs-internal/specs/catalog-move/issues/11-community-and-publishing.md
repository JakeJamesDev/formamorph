# 11: Community And Publishing

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the Catalog Pilot's pattern. The unedited tests check the English and the guard checks for misses.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the community browser view, the community and events component folders, and the menu components whose names start with `Publish`, `Podium`, `Feedback`, `EventsTab`, `MessagesTab` or `MentionsTab`.

Staff-written text stays as written (Q19): event titles and bodies, admin messages, listing text by authors. The chrome around it moves. Staff-only controls inside these files stay inline with a named exemption (Q9).

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. Guard clean on the line; the spec review rebuilt the site's import graph and confirmed `shared` for every site-reached file and `game` for the other five.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. `changedLint` gate green; `literal-guard/disable-needs-reason` is part of it.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. JSX text and an expression (`CommunityCreationsBrowser`), a prop and a handler (`ContestBar`), a plain module, an all-caps constant and a default value (`eventAckPhases.ts`), JSX text in `PublishModal`: 9 errors naming each; files restored with `git checkout`.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. Affected run: 412 files, 5,409 tests, all green; edits listed below.
- [x] The prompt request test stays green. `GameViewer.uiLanguage.test.tsx`, 3 of 3.
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. README: the area-11 namespace row, the site-reached cases, per-kind getter tables in a component, a plural word without its number, and the staff-only rules.

For you: open the Community browser, one listing and the publish dialog. Each must read as before.

## Landed

- **Strings moved:** 730 catalog entries (plural forms counted apart) from 37 files: 619 in `shared` (`shared.community.*`, `shared.feedback.*`, `shared.events.banner.*`), 111 in `game` (`game.publish.*`, `game.messagesTab.*`, `game.community.profile.*`, `game.eventAck.*`, `game.feedbackHub.title`).
  - `shared` files (the account site reaches them): `CommunityCreationsBrowser`, `CommunityBrowserHost`; in `community/`: `AgeGateDialog`, `ChangelogEntryDialog`, `ChangelogPanel`, `CommunityFilterBar`, `ContestBar`, `ContestRulesDialog`, `DownloadLinkedContent`, `HiddenGemMark`, `LikeButton`, `ListingCompatibleWorlds`, `ManageAddonsDialog`, `ModerationMarker`, `PendingUpdateSection`, `PendingUpdateTable`, `PinnedMark`, `ProfileStats`, `RemoteWorldCard`, `RemoteWorldDetailsModal`, `ReportDialog`, `SupporterListingButton`, `SupporterUntilMark`, `UserCreationsTab`; `events/EventBanner`; in `menu/`: `FeedbackDialog`, `FeedbackEditDialog`, `FeedbackFilterRow`, `FeedbackList`, `FeedbackMarkdown`, `FeedbackStatusSelect`, `FeedbackSuggestPlugin`, `FeedbackThreadView`.
  - `game` files: `PublishModal`, `MessagesTab`, `FeedbackHubDialog`, `UserProfileDialog`, `EventAckModal`, `eventAckPhases`.
  - Sentences that spliced a kind or tab word became one whole sentence per kind (`kindLines`, `kindCopy`, `tabCopy`, `listingKinds`). `ReportDialog` takes `listingKind` in place of the caller's free-text `noun`.
- **Visible change (Q2):** character counters group past 999 (`0 / 2,000`, `/ 4,000`); vote counts, `Events, N` and in-sentence counts the same.
- **Tests edited:**
  - `LikeButton.test.tsx`, `UserCreationsTab.test.tsx`: they imported `HIDDEN_LIKES_TIP` / `PRIVATE_LIKES_TIP`, now catalog keys; they assert the same English as literals.
  - `ReportDialog.test.tsx`: the target prop `noun: 'Entity'` became `listingKind: 'entity'`; assertions unchanged.
  - `site/bundleBoundary.test.ts`: the feedback route's ceiling 107 → 108. The new specifier is `@/i18n/instance`, which the feedback toasts read; `formatLocale` already bundled the module by a relative path.
  - `eslint.literal-guard.test.ts`: one exemption row per new `STAFF_ONLY` path.
- **Guard exemptions added:**
  - `STAFF_ONLY` (Q9), 14 files, each proven by its render sites:
    - `menu/EventsTab`: Admin Panel only (`MainMenu` opens it behind `isStaff`).
    - `menu/PodiumDialog`: opened only from `EventsTab` (and a dev route).
    - `menu/MentionsTab`: `ModerationTab`, inside the Admin Panel.
    - `menu/FeedbackTab`, `menu/FeedbackQueueTab`: the Admin Panel's Feedback tab.
    - `events/PosterPositionDialog`: `EventFormDialog`, the staff event form.
    - `community/ModerationMenu`: its choices apply only under `moderationHere` / `staffHere`; it renders nothing otherwise.
    - `community/QuarantineDialog`: opened from the card's quarantine button (`mayModerate = viewerIsStaff && canModerate`) and from `useReviewDecision`.
    - `community/PinnedReviewGroup`: rows only when `reviewsHere = moderation && viewerIsStaff`.
    - `community/useReviewDecision`: its dialogs open only from a decision `canModerate` allows (staff); also the staff `ReviewTab`.
    - `community/LikersDialog`: `canSeeLikers = moderation && isStaff` in the details window; `moderationHere` in the browser.
    - `community/SupporterScheduleDialog`: opened only through `isAdmin` checks on the card and in the details window (and a dev route).
    - `community/UserLikesTab`: `canSeeLikes = isStaff(me)` in `UserProfileDialog`.
    - `community/LikesMarker`: `viewerIsStaff` on the card, `canSeeLikers` in the details window.
  - Disables with `staff-only text (Q9)`: 62 (browser 26, card 14, thread view 11, details window 6, profile 2, edit dialog 2 block pairs, filter row 1).
  - Developer disables: about 20, each with its reason (control, select and radio ids, the role id, storage keys, presentation and sort ids, board ids and anchor values, row keys, phase ids, `window.open` features, `scope` on `<th>` ×4). Six existing `react-hooks/exhaustive-deps` disables gained the reason the guard asks for.
  - No list in `eslint.literal-guard.js` changed besides `STAFF_ONLY`.
- **Default names moved (Q8):** none. `That world`, `Untitled` and the unnamed fallbacks are display text only.
- **Copy faults:**
  - Straight `'`/`"` where the house style is curly: `shared:community.likeButton.hiddenTip`, `supporterListing.tips.installed` / `.unsupported` / `.upgrade`, `report.privacy`, `report.sent`, `report.detailsPlaceholder`, `addons.loseDecisions`, `creations.nothingPublished` (+`Unnamed`), `browser.replaceEditedDescription`, `browser.pending.partialDescription` / `unfinishedDescription`, `browser.tab.*.deleteDescription`; `game:publish.termsDeclined`, `initialLookOwn`, `expressionDrawFailed`.
  - No final period: `shared:community.browser.noLongerListed`, `details.postCommentFailed`, `pendingUpdate.compareDescription` / `compareDescriptionAuthor` / `discarded` / `noLongerWaiting`, `changelog.dateHint`, `likeButton.updateFailed`, `supporterListing.installFailed` / `installedNamed` / `installedUnnamed`, `report.sendFailed`, `feedback.thread.loadFailed` / `postFailed` / `saveFailed` / `deleteCommentFailed` / `answerFailed` / `voteFailed`, `feedback.edit.saveFailed`, `feedback.dialog.sendFailed` / `titleRequired` / `descriptionRequired`; `game:publish.kinds.*.description` / `loadFailed` / `publishFailed`, `publish.acceptanceFailed`, `messagesTab.loadFailed` / `dismissFailed`, `community.profile.followFailed` / `unfollowFailed`.
  - Sentence case on a label or title: `shared:community.browser.refresh` `Refresh catalog`, `resetAll`, `updatesFirst`, `redownload.*` and `overwrite.*` titles and buttons, `pending.partialTitle` / `unfinishedTitle`, `details.loadMore`, `details.reportComment` / `editComment` / `deleteComment` / `commentText`, `card.updateAvailable` (vs `details.updateAvailable` `Update Available`), `addons.updatedSinceReview`, `addons.pendingChange`, `report.whatIsWrong`, `report.anythingElse`, `feedback.thread.editThread` (vs `feedback.edit.title` `Edit This Thread`), `feedback.thread.editComment` / `deleteComment`, `feedback.filters.allCategories`, `feedback.status.allStatuses`, `feedback.markdown.unknownUser`; `game:publish.reviewTerms`, `publish.kinds.*.updateExisting` `Or update existing world:`.
  - Other: `shared:community.browser.login` `Login` (a noun on a button, beside `Log in to add yours.`); `card.byUnknown` `By Unknown`; `card.kinds.*.downloadShort` / `delete` and `card.manageAddonsUnnamed` `Manage add-ons for world` (a lowercase kind word stands in for a missing name); `likeButton.likesHidden` `Like — likes hidden`; `creations.downloads` / `comments` and `game:publish.listingOption` read `1 downloads`; `linkedContent.notes.required` `…requires it.` (it = a list); `feedback.list.loadFailed` `Failed to load these`; `feedback.dialog.*.sent` `Report filed` fragments; `feedback.list.unknownReporter` `Unknown`; `feedback.thread.edited` `· edited` and `game:messagesTab.edited` `· Edited {{date}}` hold the separator; `ageGate.attestation` names `Accept` though callers pass another label; `browser.tab.prompt.replacePresetTitle` `Replace your edited preset?`; `game:publish.publishing` `Publishing...` (three dots); `game:eventAck.seeResults` `See The Results`; `game:publish.unnamedEntry` `a world` / `unnamedEntryStart` `That world` are fragments for another file's sentences.
  - Unreachable by design: `shared:community.browser.tab.contest.noneYet` / `noneQuarantined` / `deleteTitle` / `deleteDescription` exist so the tab `switch` covers every tab.
- **Text that stays English, with its owner:**
  - Ticket 20 (`src/lib/[a-l]*`): `catalogKinds.ts` `KIND_LABELS` (rail labels; the kind word passed as `{{kind}}` into `linkedContent.kindDetail` / `kindAuthor` / `kindAuthorNeed`; the `noun` that `PublishModal` passes to ticket 10's `CompatibleWorldsSection`, which ticket 10 is changing to a kind); `browseTabs.ts` `BROWSE_TAB_LABELS`; `communityStatusFacets.ts` `STATUS_FACET_LABELS`; `anonymousLikes.ts` `ADDRESS_CAP_REACHED` (joined before a catalog sentence; its count is unformatted); `bugDiagnostics.ts`; `contentReports.ts` `REPORT_CATEGORY_LABELS`, `reportDraftError`; `addonReview.ts` `REVIEW_CHOICES`, `SHOW_FILTERS`, `SORT_ORDERS`, `waitingLabel` (`addons.noneMatch` names `Everything`, which must match `SHOW_FILTERS`); `contests.ts` section labels; `feedbackPresentation.ts` (category, type, status, sort, scope, search labels, `formatFeedbackDate`); `feedbackThreadText.ts` (staff copy); `likesMarker.ts` (staff); `listingAssociations.ts`; `listingChangelog.ts`; `listingModeration.ts` (`MODERATION_LABELS`, hints, `HELD_CHANGE_TOAST`, `fieldLabel`, `publishedMessage`).
  - Ticket 21 (`src/lib/[m-z]*`): `needsVersion.ts`; `placeLabels.ts` `PLACE_LABELS`, `tiedForFirstLine` (an English string with an unformatted count, passed as `{{tie}}`); `quarantine.ts`; `serverDate.ts`; `serverEvents.ts` `eventChipMarker`; `supporterEndDate.ts`, `supporterSchedule.ts`; `takedownNotice.ts`; `tierNames.ts`; `usePublishLinks.ts` `Failed to publish.`; `useContestWithdrawal`.
  - Ticket 10: `menu/CompatibleWorldsSection`, `ContestEntryCard`. Ticket 05: `Chip.tsx`'s remove label. Ticket 22: `AgeGateContext` (`declineNote`, `acceptLabel`). Ticket 23: `site/components/SiteAgeGate.tsx`.
  - English by ruling (Q19): event and contest titles, bodies and rules; admin message subjects, bodies and sender; listing names, descriptions and changelogs; feedback posts and comments; server error messages.
- **Left bare on purpose:** the bare stat numbers beside icons (`ProfileStats`, `UserCreationsTab`, `LikeButton`) are not in a sentence; `formatNumber` would change their English.
- **Coordination:** ticket 10 changes `CompatibleWorldsSection` to take a kind and edits the one call in `PublishModal`. `PublishModal`'s `const noun` then has no reader, and the ticket that lands second removes it.

**Not verified**

- Nothing was opened in a browser; the English is checked by the existing tests and the spec review's line-by-line compare of every moved string against its catalog text.

**For you**

- For you: open the Community browser, one listing and the publish dialog. Each must read as before.
- The account site's Community, Feedback and Profile pages now read these keys from `shared`; one look at each confirms no raw key shows.
