/**
 * The files whose classes belong in the account pages' stylesheet.
 *
 * Both directions of getting this wrong are quiet. Scanning all of `src/` puts every class the game
 * uses into a login page's CSS. Scanning too little leaves a reused control unstyled with nothing
 * failing — an avatar's circle simply comes out an oval, because `h-16` was never emitted.
 *
 * It sits apart from `tailwind.site.config.js` so a test can read it: the configs are CommonJS inside
 * an ESM package, which Vitest cannot import, and this one file can be.
 *
 * `site/bundleBoundary.test.ts` walks the site's imports and fails when a file it reaches is in
 * neither list below. The two are kept as plain paths rather than globs so that check is a string
 * comparison.
 */

/** Scanned whole, every file under them. */
const DIRECTORIES = [
  'site/',
  'src/components/ui/',
  // The community page is lazy, but it reuses the browser's component family as one route chunk.
  'src/components/community/',
  // The lazy corrections route: the screens the app's corrections dialog shares.
  'src/components/corrections/',
]

const COMMUNITY_FILES = [
  'src/views/CommunityBrowserHost.tsx',
  'src/views/CommunityCreationsBrowser.tsx',
  'src/components/ImageZoomViewer.tsx',
  'src/components/PictureImg.tsx',
  'src/components/WorldDetails.tsx',
  'src/components/ConfirmDialog.tsx',
  'src/components/TokenAutocomplete.tsx',
  'src/components/Chip.tsx',
  'src/lib/useContestWithdrawal.tsx',
  'src/components/events/EventBanner.tsx',
  'src/components/menu/MessageComposerDialog.tsx',
  'src/components/WorldCardShell.tsx',
  'src/components/TutorialPopover.tsx',
  'src/components/game/MarkdownRenderer.tsx',
  'src/components/prompt/PromptField.tsx',
  'src/components/UserName.tsx',
  'src/components/WorldActionButton.tsx',
  'src/components/PlaceBadges.tsx',
  'src/lib/previewTint.ts',
  'src/lib/rehypeQuoteSpans.ts',
  'src/components/events/EventPosterBand.tsx',
  'src/components/FullscreenShell.tsx',
  'src/components/StatusPill.tsx',
  'src/components/GradientButton.tsx',
]

/** The lazy feedback route's components, and the presentation table that holds its badge and grid classes. */
const FEEDBACK_FILES = [
  'src/components/menu/MyFeedbackSection.tsx',
  'src/components/menu/MyFeedbackTab.tsx',
  'src/components/menu/FeedbackThreadView.tsx',
  'src/components/menu/FeedbackMarkdown.tsx',
  'src/components/menu/FeedbackEditDialog.tsx',
  'src/components/menu/FeedbackList.tsx',
  'src/components/menu/FeedbackDialog.tsx',
  'src/components/menu/FeedbackFilterRow.tsx',
  'src/components/menu/FeedbackSearchInput.tsx',
  'src/components/menu/FeedbackStatusSelect.tsx',
  'src/components/menu/SimilarQuestions.tsx',
  'src/components/menu/FeedbackSuggestPlugin.tsx',
  'src/components/SuggestionList.tsx',
  'src/components/UnreadDot.tsx',
  'src/components/UnreadEdge.tsx',
  'src/lib/feedbackPresentation.ts',
  'src/lib/unreadSeverity.ts',
]

/**
 * Scanned one by one: the app files the site entry reaches.
 *
 * Listed whole rather than filtered to the ones that look like they hold classes. Scanning a file with
 * none in it costs nothing, and deciding which those are is the guess that goes wrong.
 */
const FILES = [
  'src/components/EmailMarkerNotice.tsx',
  'src/components/EntityPlaceholderArt.tsx',
  'src/components/PatreonSection.tsx',
  'src/components/RoleBadge.tsx',
  'src/components/SupporterBadge.tsx',
  'src/components/SupportersWall.tsx',
  'src/components/UserAvatar.tsx',
  'src/components/theme-provider.tsx',
  'src/components/community/AgeGateDialog.tsx',
  'src/components/community/LikeButton.tsx',
  'src/components/community/ProfileStats.tsx',
  'src/components/community/UserCreationsTab.tsx',
  'src/components/menu/AvatarCropDialog.tsx',
  'src/components/menu/DeleteAccountDialog.tsx',
  'src/components/menu/ProfileAvatarEditor.tsx',
  'src/i18n/instance.ts',
  'src/i18n/site.ts',
  'src/i18n/siteHeader.ts',
  'src/i18n/siteLanguage.ts',
  'src/i18n/siteStart.ts',
  'src/i18n/uiLanguage.ts',
  'src/lib/ageGate.ts',
  'src/lib/ageGateAuthentication.ts',
  'src/lib/apiBase.ts',
  'src/lib/appVersion.ts',
  'src/lib/buildInfo.ts',
  'src/lib/clientIdentity.ts',
  'src/lib/contentFormat.ts',
  'src/lib/avatar.ts',
  'src/lib/avatarCrop.ts',
  'src/lib/catalogKinds.ts',
  'src/lib/deletionCancellation.ts',
  'src/lib/dev/devEmailMarkerStub.ts',
  'src/lib/fetchTarget.ts',
  'src/lib/filesFrom.ts',
  'src/lib/hostedAi/unconfirmedCopy.ts',
  'src/lib/elementIcons.ts',
  'src/lib/errorDetails.ts',
  'src/lib/letterMask.ts',
  'src/lib/likeCount.ts',
  'src/lib/linkToast.tsx',
  'src/lib/listingModeration.ts',
  'src/lib/numberInputWheel.ts',
  'src/lib/placeholderArt.ts',
  'src/lib/quarantine.ts',
  'src/lib/redactUrl.ts',
  'src/lib/refusalWatch.ts',
  'src/lib/responseBody.ts',
  'src/lib/roles.ts',
  'src/lib/serverAssets.ts',
  'src/lib/serverDate.ts',
  'src/lib/featureFlags.ts',
  'src/lib/supporterFlair.ts',
  'src/lib/tierNames.ts',
  'src/lib/resetTime.ts',
  'src/i18n/formatLocale.ts',
  'src/lib/thumbAspect.ts',
  'src/lib/useCachedThumbnail.tsx',
  'src/lib/useEmailRecheck.ts',
  'src/lib/useMountedRef.ts',
  'src/lib/useRenameSubmit.ts',
  'src/lib/useResetOnOpen.ts',
  'src/lib/usernameRule.ts',
  'src/lib/utils.ts',
  'src/lib/uuid.ts',
  'src/services/AuthService.ts',
  'src/services/AgeGateService.ts',
  'src/services/authRequest.ts',
  'src/services/HostedStateService.ts',
  'src/services/PatreonService.ts',
  'src/services/PolicyService.ts',
  'src/services/responseError.ts',
  'src/services/UserService.ts',
  'src/types/index.ts',
  ...COMMUNITY_FILES,
  ...FEEDBACK_FILES,
]

module.exports = {
  DIRECTORIES,
  FILES,
  COMMUNITY_FILES,
  FEEDBACK_FILES,
  /** The two lists as Tailwind wants them. */
  content: [
    ...DIRECTORIES.map((directory) => `./${directory}**/*.{js,jsx,ts,tsx}`),
    ...FILES.map((file) => `./${file}`),
  ],
}
