/**
 * Registry + running-tab for the DEV-only dev-router (see `devRouter.ts`). One source of truth for
 * which app locations the router can jump to, so verification can land somewhere in a single call
 * instead of a click-and-screenshot crawl. Extend this as each section lands.
 *
 * `DEV_VIEWS` is also App's `currentView` type — App imports it — so a new top-level view can't drift
 * from the router. `DEV_MODAL_TABS` is guarded in `devRouter.test.ts` against each surface's own exported
 * tab list, so adding a tab without covering it here fails the test.
 */

/** Top-level screens App can route to (App types `currentView` off this — single source of truth). */
export const DEV_VIEWS = ['mainMenu', 'gameViewer'] as const;
export type DevView = (typeof DEV_VIEWS)[number];

/** Dev-only routes for panes whose real host needs a server, an admin session, or a deep click path.
 *  `customCode` opens MainMenu's Custom Code Execution dialog on canned stat code when the selected world has none; the
 *  rest mount one pane on canned props (`DevPaneRoutes`). The podium and the sent list still load from the
 *  server, so they show their empty state without one. `feedbackForm` opens on the branch `tab=` names
 *  (`bug`, `suggestion`, `question`), on a canned fill; over a stored draft it opens the Replace-draft confirm.
 *  `feedbackThread` opens the answered question from the feedback fixture (add `fixture=feedback`); `tab=staff`
 *  reads it as staff, with the triage controls. `listingComment` opens a listing's details signed in, for its
 *  comment box (add `fixture=feedback` so Preview resolves chips). `pendingUpdate` shows the author's Pending Update section of the
 *  details modal on a canned update (`devPendingUpdate`); `tab=compare` opens its Compare view. Add
 *  `fixture=review` so the held thumbnail and the listing names load. `bodyLayout` mounts the Body Layout editor
 *  on a sample Body; the real rows are at `modal=worldEditor&tab=items&subtab=equipment&fixture=items`.
 *  `road` shows the full-screen scene on the level `tab=` names (`supporter`, `supporter_plus`, `supporter_top`). `tab=checklist` opens the support checklist, and `subtab=` picks a canned state
 *  (`start`, `signedIn`, `visited`, `noPledge`, `linked`, `finished`).
 *  `supporterEnd` opens the Supporter-only schedule dialog on a three-stage listing; `tab=none` opens it on one with no schedule.
 *  `supporterSchedule` shows a Supporter-only card with a three-stage tier schedule; `tab=details` opens its details window.
 *  `mailHistory` takes `tab=marked|unmarked|empty|failed` for canned history (`devMailHistorySample.ts`).
 *  Players never navigate to these. */
export const DEV_PANE_MODALS = ['customCode', 'eventForm', 'podium', 'sentMessages', 'mailHistory', 'suspend', 'feedbackForm', 'feedbackEdit', 'feedbackThread', 'listingComment', 'changelogEntry', 'fontTune', 'revealDemo', 'presetImport', 'generateImage', 'placeholderPicker', 'rootCrash', 'textLoadFailed', 'pendingUpdate', 'bodyLayout', 'supporterEnd', 'supporterSchedule'] as const;
export type DevPaneModal = (typeof DEV_PANE_MODALS)[number];

/** Modals the router can open via `#dev?modal=…`. `settings` opens from MainMenu or GameViewer; `menu`,
 *  `worldEditor` and `community` open from MainMenu; `entity`/`export` are in game (GameViewer).
 *  `worldEditor` is an in-place modal on MainMenu (not a top-level view). `intro` plays the first-run
 *  welcome overlay on MainMenu; `tab=shapeshifter|quill|popupBook` names the intro, `subtab=replay` plays its short version, and `fixture=noCard` plays it as without a graphics card. `firstRun` opens the step that follows it, on MainMenu, even for a device
 *  that has seen it; `tab=model|wait|world` opens one of the desktop's three steps on any build, with `fixture=downloading|paused|loading|downloadFailed|loadFailed|ready` for its download and `subtab=demoAI|wait` for the choice. `localModel` is intentionally absent — it lives inside
 *  Settings→LocalModelPanel, reached via `modal=settings` + its tab, not its own name. `avatar` opens
 *  MainMenu's Avatar Customization step directly (a MainMenu sub-state, like `worldEditor`).
 *  `aiSetup` opens the AI setup gate on MainMenu in its skippable form; add `vram=<MB>` to fake the GPU read, or `vramClass=low|ok|unknown` to fake the shell's VRAM class (`#dev?modal=aiSetup&vramClass=low` shows the low-VRAM lead), or `fixture=downloading|paused|loading|downloadFailed|loadFailed|ready` for a canned download (`devAiSetupSample.ts`). `entityEditor` and
 *  `dictionaryEditor` are the *library* editors (MainMenu), distinct from the in-game `entity` modal; both
 *  open on a blank draft, so they're reachable without any stored data. `modelDetails` is the exception to
 *  that: a VRM preview has nothing to show without a stored model, so it opens the library's first model and
 *  does nothing on an empty library. `community` opens Community Creations from MainMenu,
 *  in the modal the app raises; `mode=page` swaps it for the full-page shell a site entry would use.
 *  `memoryManager` is
 *  in-game (GameViewer) and opens on an empty ledger before any turn has been summarized; `diary=<name>` opens
 *  that character's diary, and `fixture=diaries` seeds a save with diaries. `profile` opens
 *  the account dialog (Messages/Manage), `feedbackHub` the reader's side of bugs and suggestions, and
 *  `adminPanel` the admin tools (Users/Broadcasts). All three need a signed-in session, and `adminPanel`
 *  an admin one, so they open empty otherwise rather than failing. `location` is in game (GameViewer) and
 *  opens the Change Location dialog on whichever of its two views was used last, so pair it with `fixture=…`
 *  to have a world worth traveling in; `fixture=entityFollowers` puts met entities on its Map and a follower
 *  in the Entities tab. `editText` is in game (GameViewer) and
 *  opens the narration editor on the current page's text — empty before any turn, which is enough to reach
 *  its full-screen toggle, the one editor that grows in place instead of raising a window. `whatsNew` opens
 *  MainMenu's What's New dialog on the 3.7.0 seed summary rather than the live GitHub fetch; `tab=…` picks the build: `web`, `upToDate`
 *  (a desktop build with no update) or `update` (a desktop build with v3.8.0 available).
 *  `eventAck` opens the running-event acknowledge poster on a canned event (`devEventSample.ts`) instead of
 *  the events poll, so both it and the main menu's event banner are checkable without a live event; `tab=…`
 *  picks which phase, an opening or an ending. `publish` opens MainMenu's publish dialog on a canned world
 *  (`devPublishSample.ts`) and a canned running contest, so the dialog and the contest opt-in inside it are
 *  reachable on a profile with nothing published and no event really running. `worldPrompts` opens
 *  MainMenu's read-only Custom Prompts viewer; with no world selected it renders a canned sample
 *  override, so it's reachable on an empty library. `aiContext` is in game (GameViewer) and opens the
 *  AI Context inspector — empty before any turn, so pair it with `fixture=…` for real captured turns.
 *  `mentionReading` is in game (GameViewer) and shows the newest turn's Character Mentions reading.
 *  `tts` is in game (GameViewer) and opens Text to Speech on its Load Model screen.
 *  `ageGate` raises the community age attestation on demand, so its copy stays checkable on a profile
 *  that has already accepted it. `likers` opens Community Creations, its first listing's details, and the
 *  staff-only likers list on top — the same "first row in the library" trick `modelDetails` uses, since
 *  the list has nothing to show without a real listing. It needs a staff session and does nothing
 *  otherwise. `privacyPolicy` raises the sign-in privacy prompt on canned text
 *  (`devPrivacySample.ts`), because the real policy is a server row that ships switched off —
 *  without the sample the prompt would have nothing to render before the cutover.
 *  `auth` raises the login/register dialog, behind the age gate's check. `designSystem` opens the live reference
 *  showcase without mounting it in production. `enterWorld` starts normal entry for the stored world
 *  named by `tab` (or the first installed world); with `fixture=…` it stores that fixture's world and enters it
 *  (`fixture=enterOptions` is Emberwatch with World Options).
 *  `deleteAccount` opens the account-deletion flow at its first step, and `deletionCancelled` the notice
 *  a sign-in raises when it calls a pending deletion off. Neither is reachable by clicking without an
 *  account in the matching state — one needs a real password, the other a request already standing.
 *  `updateRequired` raises the Update Dialog on a canned refusal, since the real one needs a server route
 *  whose minimum version is above the running build. `usernameRename` raises the rename dialog on a
 *  canned name, since only a flagged account reaches it. `exitApp` raises the Android exit prompt, which on a
 *  phone only the hardware back button reaches. `connectReferences` raises the Connect World References step
 *  on canned rows (`devConnectReferencesSample.ts`), because in the app it opens only partway through an add
 *  in the World Editor, and only for a library item expecting something that world lacks. `manageAddons`
 *  opens Community Creations and raises the add-on review over the first world listing, the same trick
 *  `likers` uses: the dialog reads a real listing's offers, so it has nothing to show without one.
 *  `componentUpdates` raises the component update review on a canned source and two canned worlds
 *  (`devComponentUpdateSample.ts`), because in the app it opens only for a library item whose revision two
 *  installed worlds are actually behind. Its worlds are held in memory, so Apply Updates writes nothing.
 *  `worldUpdate` raises the world update review on canned rows (`devWorldUpdateSample.ts`), because in the
 *  app it opens only between "update an existing copy" and the write, for a republished world whose
 *  required set has actually moved. Apply closes it and writes nothing.
 *  `importComponent` raises the component-file import review on a canned file
 *  (`devImportComponentSample.ts`), because in the app it opens only for a chosen file that names worlds.
 *  Importing from it does write: the character lands in the library, and a world you tick gets a copy.
 *  `tab=replace` writes an edited library copy first, so the replace question opens; `tab=reviewEdited` also
 *  writes a world that links it, so the update review opens with its extra line.
 *  `replaceSource` opens the World Editor and raises the Bench's Replace From Library picker over a canned
 *  missing copy, because in the app it opens only from an Issues row whose source is gone. Replace
 *  closes it and writes nothing. `imageReplace`, `codeRename` and `replaceAll` open the World Editor and raise,
 *  on canned text, the question a generated image with no free slot asks, the offer to carry a rename into
 *  stat code, and the Replace All confirm. In the app each opens only partway through an edit. Every answer
 *  closes it and writes nothing. `savedElsewhere` and `deletedElsewhere` open the World Editor and raise
 *  the question another tab's save or delete of the open world asks. Either answer closes it and writes nothing.
 *  `deleteWorldAvatar` opens the World Editor and raises an Avatar store delete on canned entities, which
 *  writes nothing; add `tab=media` to show the Media tab's Avatars section under it. `deleteMediaEntry` opens the
 *  World Editor and raises Delete From World for an image on canned uses, which writes nothing. `layeredEditor` opens the
 *  World Editor on a new world holding a three-Layer rig and two entities, with the rig's full-screen editor open
 *  (on mobile, its pane). Edits write that unsaved world only. Add `fixture=layeredPerf` for an eight-Layer 1024 × 1536 rig
 *  that `e2e/perf` measures; `view=gameViewer&fixture=layeredPerf` puts it on a scout and the White Room backdrop. `view=gameViewer&fixture=scriptLandingMany` boots a world of 17 Owners that link Blueprint Scripts (21 runs on send, 52 at the landing); `__fmDev.scriptSlices()` reads the Script Chain's slices. `fixture=scriptLandingBig` boots 14 Scripts of 13–547 KB and a During AI Output Script over a large world's counts; `__fmDev.autoAnswerPrompts()` answers their prompts. `weatherMaskEditor` opens the
 *  World Editor and the Weather Mask brush editor over a canned picture; `tab=edit` opens it on a canned mask shared by three images that switch under it; `tab=plain` opens that mask over a plain surface. Save and Cancel close it and write nothing. `appearancePreview` opens the
 *  World Editor and a trait's Preview on canned rows and the library's first Avatar, or the bundled one. `statAppearancePreview` opens a stat's Preview the same way. Save closes it and writes nothing. `helperPrompt` opens the
 *  World Editor and the Player-Facing Description prompt; `tab=options` opens its Options page. Edits write the active preset. With `fixture=imageTags` it opens the Image Tag Prompt dialog instead. `helperPromptCompare` opens the compare view over it, on a canned edit. `demoAI` is in game (GameViewer) and opens the Demo AI dialog whatever the
  narration endpoint and the seen-key say, so it is reachable on a build that overrides the default endpoint.
 *  `persona` is in game (GameViewer) and opens the right panel's Change Persona picker. On mobile that panel
 *  mounts only on the Status tab, so open that tab first. `likePrompt` is in game (GameViewer) and shows the
 *  once-only like card on a canned listing, because a dev world was never downloaded from one and the card's
 *  answer comes from the server. Its Like press reaches the real route and fails there, which is the point
 *  at which a live listing is needed. `errorDetails` raises a canned ComfyUI rejection toast
 *  (`devErrorDetailsSample.ts`) from any view with toasts; its View Details link opens the dialog.
 *  `imageSetup` raises a canned ComfyUI connection toast the same way; its Fix connection link opens
 *  the image setup guide.
 *  `formaquestion` opens the help window over whatever is on screen. It is not a dialog, so it does not
 *  close one: open the dialog first, then the window, to see both. `formaquestionSettings` opens the window
 *  and Formaquestion Settings under it. `formaquestionCompare` adds the compare view over them, on a canned
 *  edit of the answer prompt. `formaquestionAiContext` opens the window and its AI Context under it, on two
 *  canned questions with traces, so the popup has pages to show without an AI. `formaquestionWikiConfirm` opens the
 *  window and the Open Wiki confirm, named for the section `subtab=…` gives or for the wiki home, whatever the
 *  Confirm Before Opening the Wiki setting says. `formaquestion` with `fixture=entityCards` opens the window on a
 *  canned answer with entity blocks (`devEntityCardSample.ts`): open a World Editor first for a live Add. `settingsCompare` opens Settings
 *  and the compare view over it, on a canned edit of the Narration prompt. `chipOptions` opens Settings and
 *  Chip Options over it, on a canned Entities chip. `scriptPrompt` is in game (GameViewer) and fires one
 *  canned `player.*` request through the live prompt store once the game has a turn; `tab=…` picks the shape
 *  (`devScriptPromptSamples.ts`). Pair it with `fixture=…`. `item` opens the first Item Instance's popup; pair it with `fixture=items&tab=inventory`. `road` opens the levels scene over any view, and `tab=<tier>` picks its level. `storyCard` is in game (GameViewer) and shows the Formamorph AI card whatever the turn count and seen record say; `tab=engine` shows the built-in engine card, `tab=mentions` the Character Mentions card, `tab=mentionsAsk` that card after Turn On with the Contribute Corrections question, `tab=mentionsPreview` that card with its larger preview open. `profileMerge` raises the AppData merge dialog on MainMenu at the step `tab=…` names, on canned rows (`devProfileMergeSample.ts`); its buttons close it and write nothing. `avatarEdit` is in game (GameViewer) and opens the played Avatar's editor once the entity view shows it; Save writes the live look. `modifierDisplay` opens the Modifier Display reference on its own page, on fixture data, outside the app's providers like `designSystem`; `tab=…` picks its state. `cantFit` raises the Formamorph AI can't-fit message with its tier link over any view, and `cantFitNoLink` without the link. `cantFitOpening` and `cantFitLocation` are in game (GameViewer) and raise the opening-turn and current-location forms with Open in World Editor and the tier link; their `NoLink` twins leave out the tier link. `cantFitEngine` and `cantFitEndpoint` raise the built-in engine's and another endpoint's can't-fit message, with exact numbers, over any view. `translationNotice` shows the new-translation card on MainMenu for the language `tab=…` names (default `ru`), whatever the UI Language and the dismissed record say; it still waits for the startup steps and the menu tour, and its Got It writes no record. `backupReminder` shows the backup reminder on MainMenu whatever its 7 days, the setting and the library say, and `tab=app` shows its Android 10 text; it waits as the new-translation card does, and its Remind Me button writes no record. `semanticModelNotice` shows the Semantic Model notice on MainMenu whatever its record and the device say, and it waits as those two do; pair it with `downloads=semanticPreparing`, `semanticProgress`, `semanticReady` or `semanticFailed`, or it runs the real download. `restoreOffer` shows the offer an empty library gets at startup, on canned auto backups (`devAutoBackupSample.ts`); Restore Backup opens a canned checklist whose Restore writes nothing and reloads. `backup` with `fixture=autoBackups` opens its restore side on the same canned backups, the oldest of them damaged. Its backup side opens on a canned library (`devBackupLeftOutSample.ts`) with `fixture=leftOut` (items the app can't read, above the list), `leftOutSaved` (the last step's count), `leftOutAll` (nothing readable) or `leftOutFailed` (Save fails). `DEV_PANE_MODALS` follow. */
export const DEV_MODALS = ['settings', 'entity', 'export', 'menu', 'worldEditor', 'intro', 'firstRun', 'avatar', 'backup', 'restoreOffer', 'aiSetup', 'entityEditor', 'dictionaryEditor', 'modelDetails', 'community', 'memoryManager', 'profile', 'auth', 'feedbackHub', 'corrections', 'correctionPick', 'adminPanel', 'editText', 'location', 'whatsNew', 'eventAck', 'publish', 'worldPrompts', 'aiContext', 'mentionReading', 'ageGate', 'likers', 'privacyPolicy', 'deleteAccount', 'deletionCancelled', 'updateRequired', 'usernameRename', 'exitApp', 'designSystem', 'enterWorld', 'connectReferences', 'manageAddons', 'componentUpdates', 'worldUpdate', 'importComponent', 'replaceSource', 'imageReplace', 'codeRename', 'replaceAll', 'savedElsewhere', 'deletedElsewhere', 'deleteWorldAvatar', 'deleteMediaEntry', 'layeredEditor', 'weatherMaskEditor', 'appearancePreview', 'statAppearancePreview', 'helperPrompt', 'helperPromptCompare', 'demoAI', 'persona', 'likePrompt', 'errorDetails', 'imageSetup', 'formaquestion', 'formaquestionSettings', 'formaquestionCompare', 'formaquestionAiContext', 'formaquestionWikiConfirm', 'settingsCompare', 'chipOptions', 'scriptPrompt', 'stranger', 'item', 'credits', 'unreadableWorlds', 'tts', 'road', 'storyCard', 'profileMerge', 'avatarEdit', 'modifierDisplay', 'cantFit', 'cantFitNoLink', 'cantFitOpening', 'cantFitOpeningNoLink', 'cantFitLocation', 'cantFitLocationNoLink', 'cantFitEngine', 'cantFitEndpoint', 'translationNotice', 'backupReminder', 'semanticModelNotice', ...DEV_PANE_MODALS] as const;
export type DevModal = (typeof DEV_MODALS)[number];

/** The `attach=…` value that stages sample attachments on the game view. */
export const DEV_ATTACH_SAMPLE = 'sample';

/** The `history=…` value that opens the World Editor's History popover. */
export const DEV_HISTORY_OPEN = 'open';

/** Coverage ledger: tabbed surface → the sub-tabs the router can target (via `tab=…`). Kept in lockstep
 *  with each surface's own exported tab list by `devRouter.test.ts`. Add a surface's tabs here when wired. */
export const DEV_MODAL_TABS = {
  // The Context Menu reference exposes both production group dialogs with isolated data.
  designSystemGroupPicker: ['picker', 'create'],
  // The Modifier Display reference's states (`modifierDisplayStates.ts`).
  modifierDisplay: ['breakdown', 'traitSources', 'bodySource', 'effects', 'effectsEmpty', 'calloutItem', 'calloutScript'],
  // `tab=display&fixture=contribute` shows Contribute Corrections for a signed-in, attested player (Character Mentions on).
  // `tab=data&subtab=downloads` lands on the Downloads section. `fixture=downloads-<sample>` fills it with a made-up
  // item whose download runs on a timer; `DOWNLOAD_SAMPLES` names the samples (`#dev?modal=settings&tab=data&subtab=downloads&fixture=downloads-progress`).
  // `downloads=<sample>` gives any view the same items, and the circle over them; `CIRCLE_SAMPLES` adds samples with two
  // items (`#dev?view=mainMenu&downloads=two`), and `SEMANTIC_SAMPLES` fills the first-run step (`#dev?modal=firstRun&downloads=semanticFailed`)
  // and the menu's notice (`#dev?view=mainMenu&modal=semanticModelNotice&downloads=semanticFailed`).
  settings: ['display', 'output', 'prompts', 'tools', 'endpoints', 'data'],
  // Settings → Tools opens a New Tool draft on its edit tab with `subtab=…`
  // (`#dev?modal=settings&tab=tools&subtab=handler`). The Tools tab is Advanced only.
  settingsToolEdit: ['definition', 'parameters', 'handler', 'tryIt'],
  // Settings → Endpoints opens its own tab with the same `subtab=…` (`#dev?modal=settings&tab=endpoints&subtab=image`).
  // `tagPrompt` is Advanced only and hidden while image generation is off. `fixture=fai-<state>` shows the
  // Formamorph AI preset in one of its states and selects nothing (`#dev?modal=settings&tab=endpoints&subtab=text&fixture=fai-locked`). `fixture=fai-notice-75`, `fai-notice-90` and `fai-notice-exhausted` raise the allowance notices.
  // `subtab=engine` opens Text on the built-in engine's panel whatever preset is active, and pulses Context Size.
  settingsEndpoints: ['text', 'image', 'tagPrompt', 'engine'],
  worldEditor: ['overview', 'openings', 'media', 'entities', 'locations', 'items', 'traits', 'stats', 'effects', 'skills', 'dictionary', 'placeholders', 'scripts', 'tools', 'options'],
  // Community Creations browses one kind per tab, plus Contest — a view over the worlds already in the
  // catalog rather than a fourth kind (see lib/browseTabs). `tab=contest` serves canned contests, so the
  // tab is reachable whether or not one is really running. `fixture=review` shows the viewer as an admin
  // with the review queue's listings pinned above the results (`#dev?modal=community&fixture=review`).
  // `fixture=moderation` is the same admin viewer with the Moderation popover open. `fixture=likesMarker`
  // serves a staff catalog with Likes Markers (`devLikesStub.ts`); `tab=contest` plus its archive selector
  // shows the marked contest entries, and `modal=likers` opens the canned audit.
  // `fixture=hiddenGems` flags the three least-downloaded worlds of the real catalog as Hidden Gems.
  // `fixture=newerFormat` serves a canned catalog with every other listing in a newer format (`devNewerFormatStub.ts`).
  community: ['world', 'entity', 'dictionary', 'model', 'prompt', 'mascot', 'contest'],
  // The publish dialog's canned payload: a world by default, or a prompt with `tab=prompt`.
  publish: ['world', 'prompt'],
  // The account dialog: admin messages, the follow feed, the terms, and the account settings. Log Out is a
  // header button rather than a tab, so it is not routable. `tab=settings&fixture=emailMarker-bounce` (or
  // `-complaint`) shows a marked address on a sample account (`devEmailMarkerStub.ts`).
  profile: ['messages', 'notifications', 'terms', 'settings'],
  // `tab=supporters` needs the age gate accepted. Add `fixture=supporters` for a canned wall (`devSupportersSample.ts`).
  // `tab=corrections&fixture=corrections` shows canned text-correction credits (`devCorrectionsStub.ts`), also behind the age gate.
  credits: ['credits', 'supporters', 'corrections', 'licenses'],
  // The reader's side of feedback, behind the main menu's Feedback button; one tab per branch. Add
  // `fixture=feedback` to serve a canned board (`devFeedbackStub.ts`); the admin feedback route takes it too.
  feedbackHub: ['bugs', 'suggestions', 'questions'],
  // Correct Formamorph's Text, opened from the Feedback window: every text, then the player's own corrections.
  // Add `fixture=corrections` to serve canned text and corrections (`devCorrectionsStub.ts`). `tab=review` is the
  // review queue: `fixture=corrections` reviews as staff, `fixture=correctionsReviewer` as an English reviewer, and
  // `fixture=correctionsNoRole` as an account with no role, which sees no queue. `fixture=correctionsLanguages`
  // adds the test language, so the strings list shows its language picker. `tab=mine` shows the credit choice.
  // `tab=review&subtab=flag` opens the flag dialog on the first author of the selected text.
  corrections: ['strings', 'mine', 'review'],
  // The dialog that Correct Text opens on a right-clicked text: `corrections` (one key with corrections),
  // `none` (one key, none sent), `several` (the two keys that read Delete save), `agreement` (the
  // agreement step at Send). Pair it with `fixture=corrections`.
  correctionPick: ['corrections', 'none', 'several', 'agreement'],
  // The admin tools: accounts, broadcasts, the publish policies, the events calendar, the feedback
  // queues, the moderation queues, and the log. `tab=events` serves a canned calendar (`devEventSample.ts`),
  // so the tab's three groups are reachable without a live server; which of its two role views appears
  // follows the session. `tab=moderation` needs a live server for reports — it opens empty otherwise.
  // `tab=serverSettings` is the Server tab: one box per server setting, read from the live server, so
  // against a server without the settings routes each row reports that it went unanswered.
  // `fixture=serverSettings` serves every row from memory (`devServerSettingsStub.ts`).
  // There a Burst Size under 2 and a Refusal Alert Window over 1440 are refused.
  // `tab=moderation&subtab=mentions&fixture=review` serves a canned Mentions queue (`devMentionsStub.ts`).
  // `fixture=hostedAi` adds the Formamorph AI panel over canned routes (`devHostedAiSample.ts`).
  // `tab=usage&fixture=usage` draws the Usage tab over canned figures (`devUsageSample.ts`).
  // `tab=mail` with `fixture=mail` (healthy) or `fixture=mailReview` (SES under review) draws the Mail tab over canned figures (`devMailSample.ts`).
  // `tab=storage&fixture=storage` draws the Storage tab over a canned report (`devStorageSample.ts`).
  // `tab=reviewers&fixture=corrections` lists canned reviewers and flagged people (`devCorrectionsStub.ts`).
  adminPanel: ['users', 'feedback', 'moderation', 'reviewers', 'usage', 'mail', 'events', 'broadcasts', 'policies', 'storage', 'serverSettings', 'log'],
  // Admin Panel → Events uses the `subtab=…` slot for which of its two role views to render over the
  // canned calendar, so the moderator's read-only half is reachable without a second account.
  adminPanelEvents: ['admin', 'staff'],
  // The World Editor's Locations tab shows one of two views of the same locations, switched with `subtab=…`
  // (`#dev?modal=worldEditor&tab=locations&subtab=canvas`). Adding `fullscreen=1` opens the canvas in its
  // full-screen window on arrival — the same canvas, so it is not a third view and not listed as one.
  // With it, `pick=<entity id>` picks that entity on it, and `pick=<entity id>:knownIn` starts in Known In mode;
  // `fixture=entityPresence` has a range warning on `dev-sentry`. Beside the panel a pick shows only as a
  // selected row on the open location's Presence tab.
  worldEditorLocations: ['list', 'canvas'],
  // The World Editor's entity panel splits its fields across its own tabs, reached with the same `subtab=…`
  // slot over the Entities tab (`#dev?modal=worldEditor&tab=entities&subtab=descriptions`). It lands on the
  // panel, so pair it with a world that has an entity to select. `openings` and `placeholders` are Advanced only.
  // `fixture=entityPresence` gives the Archivist Relationships rows on `profile`.
  worldEditorEntity: ['profile', 'descriptions', 'items', 'skills', 'presence', 'traits', 'stats', 'placeholders', 'openings'],
  // The item panel's own tabs, in the same `subtab=…` slot over the Items tab
  // (`#dev?modal=worldEditor&tab=items&subtab=properties`). `fixture=items` gives a world with items and slots.
  // `subtab=equipment` and `subtab=currencies` open their pinned entries instead of an item.
  worldEditorItem: ['profile', 'descriptions', 'properties', 'effects', 'requirements', 'scripts', 'placeholders'],
  // The Effect panel's own tabs, in the same `subtab=…` slot over the Effects tab
  // (`#dev?modal=worldEditor&tab=effects&subtab=changes`). `scripts` is Advanced only. `fixture=items` gives a
  // world with two Effects.
  worldEditorEffect: ['profile', 'changes', 'scripts'],
  // The Skill panel's own tabs, in the same `subtab=…` slot over the Skills tab
  // (`#dev?modal=worldEditor&tab=skills&subtab=results`). `scripts` is Advanced only. `fixture=items` gives a world
  // with two Skills, and an entity that has one (`tab=entities&subtab=skills`).
  worldEditorSkill: ['profile', 'use', 'results', 'scripts'],
  // The library entity editor (`#dev?modal=entityEditor&tab=placeholders`). It opens on a blank draft and is
  // never in Simple mode, so every tab is reachable. `fixture=gallery` opens it on an entity whose images carry
  // Visibility rules (`#dev?modal=entityEditor&tab=entity&subtab=profile&fixture=gallery`).
  entityEditor: ['entity', 'traits', 'stats', 'placeholders'],
  dictionaryEditor: ['overview', 'dictionary', 'placeholders'],
  // Its Entity tab's sub-tabs, reached with `subtab=…` (`#dev?modal=entityEditor&tab=entity&subtab=openings`).
  entityEditorEntity: ['profile', 'descriptions', 'openings'],
  // The library dictionary editor's entry panel, reached with `subtab=…` on its Dictionary tab
  // (`#dev?modal=dictionaryEditor&tab=dictionary&subtab=matching`). A subtab seeds the blank draft with one entry.
  dictionaryEditorEntry: ['details', 'matching'],
  // The World Editor's location panel does the same over the Locations tab
  // (`#dev?modal=worldEditor&tab=locations&subtab=presence`). It shares that tab's `subtab=…` slot with the
  // List/Canvas switch above, which is why no value may appear in both lists. `pins` is Advanced only.
  // `fixture=entityPresence` loads a cast for the Presence tab's Entities Here rows; select The White Room.
  worldEditorLocation: ['details', 'presence', 'connections', 'items', 'media', 'pins', 'openings'],
  // The World Editor's Overview right column does the same over the Overview tab
  // (`#dev?modal=worldEditor&tab=overview&subtab=prompts`). `prompts` is Advanced only, and
  // Simple mode leaves one tab and no strip.
  worldEditorOverview: ['details', 'prompts'],
  // One world prompt with Show Whole Request on, over the same `subtab=…` slot (`#dev?modal=worldEditor&tab=overview&subtab=anatomyStats`).
  // Needs an Advanced editor.
  worldPromptAnatomy: ['anatomy', 'anatomyChoices', 'anatomyStats'],
  // The World Editor's stat panel does the same over the Stats tab
  // (`#dev?modal=worldEditor&tab=stats&subtab=code`). `descriptors` and `code` are Advanced only, so land
  // those on an Advanced editor.
  worldEditorStat: ['details', 'appearance', 'descriptors', 'code'],
  // The World Editor's trait panel does the same over the Traits tab
  // (`#dev?modal=worldEditor&tab=traits&subtab=stats`). `pins` is Advanced only.
  worldEditorTrait: ['details', 'availability', 'stats', 'appearance', 'pins', 'scripts'],
  // The World Editor's dictionary entry panel does the same over the Dictionary tab
  // (`#dev?modal=worldEditor&tab=dictionary&subtab=matching`). It lands on the entry panel, so pair it with
  // a book that has an entry to select. `matching` is Advanced only, and Simple mode leaves one tab and no
  // strip, so land it on an Advanced editor.
  worldEditorEntry: ['details', 'matching'],
  // The World Editor's dictionary book panel shares that `subtab=…` slot
  // (`#dev?modal=worldEditor&tab=dictionary&subtab=placeholders`). It lands on the book panel, so pair it
  // with a book to select. `placeholders` is Advanced only.
  worldEditorBook: ['details', 'placeholders'],
  // The placeholder panel's own tabs, in any host that opens one (`#dev?modal=worldEditor&tab=placeholders&subtab=pins`).
  // It lands on the panel, so pair it with a placeholder to select. `pins` needs Advanced mode and a world.
  worldEditorPlaceholder: ['details', 'pins'],
  // The World Editor's Test Bench: `bench=…` opens the full panel — at whichever placement is remembered —
  // on the instrument it names (`#dev?modal=worldEditor&bench=issues`). Only built instruments are listed,
  // since an unbuilt tab renders
  // disabled and has nothing to land on, so adding one here is part of building it.
  worldEditorBench: ['issues', 'triggers', 'aiContext', 'opening', 'skills'],
  // The World Editor's History popover: `history=open` opens it (`#dev?modal=worldEditor&history=open`).
  worldEditorHistory: [DEV_HISTORY_OPEN],
  // The World Editor's Authoring Tour: `tour=…` opens the editor on a new blank world with the tour at that
  // step, every earlier step already taken with its example (`#dev?modal=worldEditor&tour=location-name`).
  worldEditorTour: [
    'world-name', 'world-ai-description', 'world-thumbnail',
    'add-location', 'location-name', 'location-player-description', 'location-ai-description', 'location-image',
    'location-starting',
    'add-second-location', 'second-location-name', 'location-connection',
    'add-entity', 'entity-name', 'entity-locations', 'entity-pronouns', 'entity-image', 'entity-player-description',
    'entity-ai-description',
    'add-stat', 'stat-name', 'stat-description',
    'add-trait', 'trait-name', 'trait-ai-description', 'trait-stat-change',
    'add-dictionary-entry', 'dictionary-name-keywords', 'dictionary-value',
    'editor-mode', 'play',
  ],
  // Admin Panel → Policies has a second level, one sub-tab per authored popup, reached with `subtab=…`.
  adminPanelPolicies: ['uploadGate', 'tagNotice', 'privacyPolicy'],
  // Admin Panel → Feedback uses the same `subtab=…` slot, one per branch.
  adminPanelFeedback: ['bugs', 'suggestions', 'questions'],
  // Admin Panel → Moderation uses it too: the report queue, the review queue and the auto-approvals.
  // `fixture=review` serves a canned review queue and auto-approval list (`devReviewStub.ts`), and
  // `pick=<item id>` opens one item's dialog
  // (`#dev?modal=adminPanel&tab=moderation&subtab=review&fixture=review&pick=dev-review-new`;
  // `subtab=auto` lands on the auto-approvals).
  adminPanelModeration: ['reports', 'review', 'auto', 'mentions'],
  // The acknowledge poster renders one of an event's two phases; `tab=…` picks which the canned event is at.
  eventAck: ['start', 'end'],
  // What's New's canned builds (`whatsNewDevStates.ts`).
  whatsNew: ['web', 'upToDate', 'update', 'missingLauncher', 'patch'],
  // `player.*` prompt shapes on the game view (`#dev?view=gameViewer&fixture=whiteRoom&modal=scriptPrompt&tab=askLong`).
  scriptPrompt: ['confirm', 'ask', 'askLong', 'askMulti', 'input', 'tell', 'toast'],
  // MainMenu's library card-type switcher. Not a modal: reached with `tab=…` and no `modal=…`, i.e.
  // `#dev?view=mainMenu&tab=models`. Listed here so the same drift guard covers it.
  mainMenu: ['worlds', 'entities', 'dictionaries', 'models'],
  // Settings → Prompts opens one prompt with `subtab=…` (`#dev?modal=settings&tab=prompts&subtab=choices`).
  // A prompt whose feature is off is not in the rail, and the panel lands on Narration.
  settingsPrompts: [
    'narration', 'thinking', 'director', 'character', 'discover', 'storyboard', 'choices',
    'location', 'movecheck', 'narratedmove', 'entitylocation', 'statpick', 'statupdates', 'itempick', 'inventory', 'itemdescription', 'skilluses', 'timepassed', 'timeopening', 'weather', 'summary', 'diary', 'scenetags',
  ],
  // Settings → Prompts has a THIRD level: which surface of the open prompt is on show, reached with
  // `surface=…` (`#dev?modal=settings&tab=prompts&subtab=narration&surface=anatomy`). `anatomy` is the
  // hub every prompt lands on, not an editor; the panel falls back to it wherever a surface doesn't apply.
  settingsPromptSurfaces: ['system', 'user', 'messages', 'options', 'anatomy'],
  // Settings → Prompts preset-level entries, reached with `subtab=…` in place of a prompt
  // (`#dev?modal=settings&tab=prompts&subtab=overview`). A built-in preset shows none and lands on Narration.
  settingsPromptPreset: ['overview'],
  // GameViewer's side panels: Entities/Notes/Memory/Logs on the left, Stats/Traits/Effects/Inventory/Location
  // on the right. Also not a modal: `#dev?view=gameViewer&tab=memory`. Effects shows with
  // `fixture=entityEffects`, Skills with `fixture=entitySkills` (`modal=entity` opens its Skill holder), Inventory with `fixture=items`; World
  // Options shows with `fixture=options` (`tab=options`). The mobile-only `model` tab is deliberately not routable.
  gameViewer: ['entities', 'notes', 'memory', 'logs', 'stats', 'traits', 'effects', 'skills', 'inventory', 'location', 'options'],
  // The narration panel's layout, reached with `mode=…` on the game view (`#dev?view=gameViewer&mode=chat`).
  // It overrides the Narration Layout setting without saving it.
  gameViewerLayout: ['pages', 'chat'],
  // Attached images on the game view, reached with `attach=…` (`#dev?view=gameViewer&fixture=whiteRoom&attach=sample`).
  // `sample` turns Image Attachments on, then runs sample images through the attach path: two wait in the
  // action box and two ride the latest turn's action.
  gameViewerAttach: [DEV_ATTACH_SAMPLE],
  // The Allowance Ring in one state, reached with `allowance=…` (`#dev?view=gameViewer&fixture=whiteRoom&allowance=warned`).
  // `warned` sits past the lower threshold and `warned-high` past the highest. Nothing is read or saved.
  gameViewerAllowance: ['ready', 'warned', 'warned-high', 'exhausted', 'paused', 'unconfirmed', 'locked', 'signed-out', 'privacy-required', 'suspended', 'age-gate', 'outdated', 'unavailable'],
  // The Formaquestion window's parts (`#dev?modal=formaquestion&tab=guide`). `subtab=…` takes a docs
  // section id and opens it in the reader. `mode=wide` or `mode=narrow` picks the layout. `fullscreen=1`
  // opens the Guide full screen over the window.
  formaquestion: ['ask', 'search', 'guide'],
  // Formaquestion Settings (`#dev?modal=formaquestionSettings&tab=general`).
  formaquestionSettings: ['general', 'endpoint', 'prompts', 'tools', 'mascot'],
  // The AppData merge dialog's steps (`#dev?modal=profileMerge&tab=run`).
  profileMerge: ['offer', 'run', 'result'],
} as const;

// A build that bundles no Avatar (Steam), reached with `avatars=…` on a fresh page load (`devAvatars.ts`). It empties the
// dev profile's Avatar library first. `none` leaves it empty: the library grid (`#dev?view=mainMenu&tab=models&avatars=none`)
// and Avatar Customization (`#dev?modal=avatar&avatars=none`) show their empty states. `lockedMissing` is the same with a
// world pick that names an Avatar the library lacks (`#dev?modal=avatar&avatars=lockedMissing`).
// `edition=steam` on any route shows the Steam build's screens (src/lib/featureFlags.ts), and `edition=standard` ends it.
// It holds for the browser tab, and a change reloads the page.
// Admin Panel → Policies uses the `subtab=…` slot, and its two are fixed, so they are guarded above.
// `fixture=lockedWorld` on a fresh page load stores a world in a newer format, so the library shows its locked tile
// (`#dev?view=mainMenu&fixture=lockedWorld`, `devLockedWorld.ts`). `fixture=lockedSave` stores a save in a newer
// format, so Load Game lists it locked under "The Glass Archive" (`devLockedSave.ts`).
// `fixture=lockedComponents` does the same for an entity and a dictionary (`#dev?view=mainMenu&tab=entities&fixture=lockedComponents`,
// `tab=dictionaries`).
// Mid-game boot fixtures live in `devFixtures.ts` (`DEV_FIXTURES`); reached via `bootFixture(name)`.
// `bundled-<world id>` starts a new game in a bundled world on its first Opening Narration (`fixture=bundled-sugarscape`).
// The main menu's seasonal scene reads `date=YYYY-MM-DD` as local noon of that day in place of now
// (`#dev?view=mainMenu&date=2026-12-18`), or `date=YYYY-MM-DDTHH:MM[:SS]` as that local time
// (`date=2026-12-31T23:58:55`, 65 s before midnight). The scene's clock runs on from there. An invalid value falls back to now.
// A forced date keeps the midnight show's record in memory for the page load, so every load on January 1 replays the show.
// `showAt=<seconds>` paints one still frame of the show on the New Year scene (`date=2027-01-01&showAt=7`).
