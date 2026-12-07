import i18next from 'eslint-plugin-i18next'
import { DOM_TAGS } from 'eslint-plugin-i18next/lib/constants.js'
import { RAW_TEXT_SIZE_FILES, RAW_TEXT_SIZE_SELECTORS } from './eslint.raw-text-size.js'

/**
 * The literal guard: inline player-facing text fails the lint in every file of an area that is on.
 * src/i18n/README.md ("The literal guard") says how to exempt a string and how a ticket turns on its line.
 */

const PILOT_FILES = ['src/components/modals/LoadGameDialog.tsx', 'src/components/modals/SaveList.tsx']
const SHARED_COMPONENTS = ['src/components/ConfirmDialog.tsx', 'src/components/SortableList.tsx', 'src/components/NeedsVersion.tsx']
const SHARED_LIB_A_TO_L = ['src/lib/dndAutoScroll.ts', 'src/lib/feedbackToast.ts', 'src/lib/importFiles.ts', 'src/lib/linkToast.tsx']
const SHARED_LIB_M_TO_Z = ['src/lib/sortableDrag.ts', 'src/lib/sortableOrder.ts', 'src/lib/useSortableIds.ts', 'src/lib/saveFailureToast.tsx', 'src/lib/writtenImportError.ts', 'src/lib/supporterCopy.ts']
const SETTINGS_MODALS = [
  'src/components/modals/{Settings,settings,Endpoint,TextEndpoint,Tool,Preset,LocalModel,Cuda,Capability,Hosted,ModelDetails,RequestAnatomy,CharacterMentionsRows}*',
  'src/components/modals/*SettingsSection.*',
  'src/components/modals/*Guide.*',
]
const COMMUNITY_MENU = ['src/components/menu/{Publish,Podium,Feedback,EventsTab,MessagesTab,MentionsTab}*']
const COMMUNITY_VIEWS = ['src/views/CommunityCreationsBrowser.tsx', 'src/views/CommunityBrowserHost.tsx']
/** The Translation Corrections effort's screens, outside the Catalog Move's lines. */
const CORRECTIONS_MENU = [
  'src/components/menu/{CorrectionsDialog,CorrectionPickHost,ReviewersTab,FlaggedPeople}.tsx',
]
const CORRECTIONS_SITE = ['site/pages/{TranslatePage,TranslateCreditsPage}.tsx']

/**
 * The record of ownership for the Catalog Move: one line per ticket, the files it moves and owns.
 * A ticket turns on its own line only. `ignores` are the files another line or an exemption owns.
 */
export const LITERAL_GUARD_AREAS = [
  { ticket: 'pilot', on: true, files: PILOT_FILES },
  {
    ticket: '04',
    on: true,
    files: ['src/components/ui/**', 'src/components/dnd/**', ...SHARED_COMPONENTS, ...SHARED_LIB_A_TO_L, ...SHARED_LIB_M_TO_Z],
  },
  { ticket: '05', on: true, files: ['src/components/*'], ignores: SHARED_COMPONENTS },
  { ticket: '06', on: true, files: SETTINGS_MODALS },
  { ticket: '07', on: true, files: ['src/components/modals/**'], ignores: [...SETTINGS_MODALS, ...PILOT_FILES] },
  { ticket: '08', on: true, files: ['src/components/game/**', 'src/components/aiContext/**'] },
  { ticket: '09', on: true, files: ['src/views/GameViewer.tsx'] },
  { ticket: '10', on: true, files: ['src/views/MainMenu.tsx', 'src/components/menu/**'], ignores: [...COMMUNITY_MENU, ...CORRECTIONS_MENU] },
  { ticket: '11', on: true, files: [...COMMUNITY_VIEWS, 'src/components/community/**', 'src/components/events/**', ...COMMUNITY_MENU] },
  {
    ticket: '12',
    on: true,
    files: ['src/views/*', 'src/components/library/**', 'src/components/road/**', 'src/components/whatsNew/**', 'src/components/presetHeader/**'],
    ignores: ['src/views/GameViewer.tsx', 'src/views/MainMenu.tsx', 'src/views/WorldEditor.tsx', ...COMMUNITY_VIEWS],
  },
  { ticket: '13', on: true, files: ['src/views/WorldEditor.tsx', 'src/components/editor/**'] },
  { ticket: '14', on: true, files: ['src/managers/[a-lA-L]*'] },
  { ticket: '15', on: true, files: ['src/managers/[m-zM-Z]*', 'src/managers/*/**'] },
  { ticket: '16', on: true, files: ['src/components/prompt/**', 'src/lib/chipValues/**'] },
  {
    ticket: '17',
    on: true,
    files: ['src/components/formaquestion/**', 'src/components/authoringTour/**', 'src/lib/formaquestion/**', 'src/lib/authoringTour/**', 'src/lib/docs/**'],
  },
  { ticket: '18', on: true, files: ['src/lib/testBench/**'] },
  {
    ticket: '19',
    on: true,
    files: ['src/lib/*/**'],
    ignores: [
      'src/lib/{chipValues,formaquestion,authoringTour,docs,testBench}/**',
      'src/lib/{__fixtures__,__parity__,__snapshots__}/**',
    ],
  },
  { ticket: '20', on: true, files: ['src/lib/[a-lA-L]*.{ts,tsx}'], ignores: SHARED_LIB_A_TO_L },
  { ticket: '21', on: true, files: ['src/lib/[m-zM-Z]*'], ignores: SHARED_LIB_M_TO_Z },
  { ticket: '22', on: true, files: ['src/services/**', 'src/contexts/**', 'src/hooks/**', 'src/App.tsx', 'src/main.tsx', 'src/fonts.ts'] },
  { ticket: '23', on: true, files: ['site/**'], ignores: CORRECTIONS_SITE },
  // The shell's catalog code is in no line, like src/i18n/.
  { ticket: '24', on: true, files: ['electron/**'], ignores: ['electron/{shellLanguage,uiLanguage,generatedLanguage,formatLocaleRule}.cjs'] },
  // Not a Catalog Move ticket: the Translation Corrections effort's screens, on from the start.
  {
    ticket: 'translation-corrections',
    on: true,
    files: ['src/components/corrections/**', ...CORRECTIONS_MENU, ...CORRECTIONS_SITE],
  },
]

/** Developer-only screens and data: they stay inline (spec Q4). */
export const DEV_ONLY = [
  'src/components/dev/**',
  'src/components/design-system/**',
  'src/components/DevFixtureLoader.tsx',
  'src/components/editor/DevEditorPrompts.tsx',
  'src/components/prompt/DevChipOptions.tsx',
  'src/components/UiLanguageDevRoute.tsx',
  'src/views/DesignSystemShowcase.tsx',
  'src/views/ModifierDisplayPrototype.tsx',
  'src/lib/dev/**',
  'src/lib/devFixtures/**',
  'src/lib/dev[A-Z]*',
  'src/lib/hostedAi/devHostedSamples.ts',
  'src/components/ViewportReadout.tsx',
  // The desktop responsiveness meter: on only with its developer flag, and it writes to the console.
  'electron/perfMeter.cjs',
]

/** Third-party code copied into the repo: no string in it is text. */
export const VENDORED = ['src/components/game/statusGlyphs/animate-ui/**']

/** Formaquestion's prompt text, tool descriptions and tool results: only the model reads them (spec Q7, Q15). */
const HELP_PROMPT_COPY = [
  'src/lib/formaquestion/{helpPrompt,helpCodeRider,helpWorldRules,helpIntent,helpPicks,helpRoll,helpFace,helpCodeTest}.ts',
  'src/lib/formaquestion/{docsLookup,gameWorld,storySoFar,helpCreate,surfaceHint,generalKnowledge,entityBlock,worldIndex}.ts',
]

/**
 * AI prompt text: it stays English (spec Q15). The surface labels feed only Formaquestion's prompt; the built-in Tools
 * are definitions the model reads.
 */
export const PROMPT_COPY = [
  'src/components/game/GamePrompts.ts',
  'src/components/game/ExperimentalPrompts.ts',
  'src/lib/surface/surfaceLabels.ts',
  'src/lib/tools/{toolCatalog,rollTool}.ts',
  'src/lib/turnPipeline/turnPasses.ts',
  ...HELP_PROMPT_COPY,
  'src/lib/locationContext.ts',
  'src/lib/bridgeDescription.ts',
  // Prompt history assembly and its English keyword stopwords; the Weather Pass and the staged planner's prompts and reply parsing.
  'src/lib/{turnBanding,weatherPass,stagedPlanning}.ts',
]

/** Rewrites of script code, and the sandbox source the script engine runs: every string in them is code. */
export const CODE_TEXT = ['src/lib/tools/toolTextMigration.ts', 'src/lib/statCodeExecutor.ts']

/**
 * Sample worlds behind the chip preview and the Tool Try It, and sample turns that editor runs and the reveal
 * test command feed: world content, so they stay English like the bundled worlds (spec Q15).
 */
export const SAMPLE_WORLD = [
  'src/lib/chipValues/sampleScene.ts',
  'src/lib/tools/sampleToolSnapshot.ts',
  'src/lib/scriptTestSamples.ts',
  'src/lib/revealTestScripts.ts',
  'src/lib/markdownSample.ts',
  'src/lib/previewValuePool.ts',
]

/** Rules, word lists, tokenizers and probe text of the English-only speech and mention models: they follow the model's language. */
export const ENGLISH_MODEL_DATA = [
  'src/lib/tts/{textCleanup,britishRules,homographs,textToPhonemes}.ts',
  'src/lib/coref/{mentionReading,wordTokenizer,bpe,probePassage}.ts',
  'src/lib/characterCandidates.ts',
]

/** Screens only staff can open: they stay English (spec Q9). A ticket adds its staff screens when it turns its line on. */
export const STAFF_ONLY = [
  'src/components/menu/EventsTab.tsx',
  'src/components/menu/PodiumDialog.tsx',
  'src/components/menu/MentionsTab.tsx',
  'src/components/menu/FeedbackTab.tsx',
  'src/components/menu/FeedbackQueueTab.tsx',
  'src/components/events/PosterPositionDialog.tsx',
  'src/components/community/ModerationMenu.tsx',
  'src/components/community/QuarantineDialog.tsx',
  'src/components/community/PinnedReviewGroup.tsx',
  'src/components/community/useReviewDecision.tsx',
  'src/components/community/LikersDialog.tsx',
  'src/components/community/SupporterScheduleDialog.tsx',
  'src/components/community/UserLikesTab.tsx',
  'src/components/community/LikesMarker.tsx',
  'src/components/menu/AdminPanelDialog.tsx',
  'src/components/menu/adminPanelTabs.ts',
  'src/components/menu/AuditLogTab.tsx',
  'src/components/menu/AutoApprovedTab.tsx',
  'src/components/menu/BroadcastsTab.tsx',
  'src/components/menu/EventFormDialog.tsx',
  'src/components/menu/HostedAiPanel.tsx',
  'src/components/menu/LinkedAccountsPanel.tsx',
  'src/components/menu/MailHistoryDialog.tsx',
  'src/components/menu/MailTab.tsx',
  'src/components/menu/ManageUsersTab.tsx',
  'src/components/menu/MessageComposerDialog.tsx',
  'src/components/menu/ModerationTab.tsx',
  'src/components/menu/moderationTabs.ts',
  'src/components/menu/PauseAddressesDialog.tsx',
  'src/components/menu/PausedNetworksDialog.tsx',
  'src/components/menu/PoliciesTab.tsx',
  'src/components/menu/policiesTabs.ts',
  'src/components/menu/ReportsTab.tsx',
  'src/components/menu/ReviewItemDialog.tsx',
  'src/components/menu/ReviewTab.tsx',
  'src/components/menu/SentMessageList.tsx',
  'src/components/menu/SentMessagesDialog.tsx',
  'src/components/menu/ServerSettingsTab.tsx',
  'src/components/menu/StorageTab.tsx',
  'src/components/menu/SupporterOnlyCard.tsx',
  'src/components/menu/SupporterScheduleFields.tsx',
  'src/components/menu/SuspendDialog.tsx',
  'src/components/menu/UsageTab.tsx',
  'src/lib/coref/contributionReview.ts',
  'src/services/{HostedAiAdminService,MailHistoryService,MailReportService,StorageReportService,AuditService,ServerSettingsService}.ts',
  'src/lib/auditPresentation.ts',
  'src/lib/adminEvents.ts',
  'src/lib/accountAge.ts',
  'src/lib/usageReport.ts',
  'src/lib/storageReport.ts',
  'src/lib/suspension.ts',
  'src/lib/takedownNotice.ts',
]

/** The bundled help topics: guide text stays English (spec Q15). */
export const ENGLISH_GUIDE = ['src/lib/helpTopics.ts']

/** Test support outside test files: only tests import these. */
const TEST_SUPPORT = [
  'src/lib/turnPipeline/{turnTestInputs,parityTestInputs,turnLandingFakePort,scriptLandingFakePort}.ts',
  'src/lib/surface/surfaceReportChecks.ts',
  'src/lib/componentTypeDecisions.ts',
  'site/test/**',
  // The username rule's shared fixture, copied from the server's tests.
  'src/lib/usernameRuleCases.json',
  // A stand-in llama-server for the engine tests.
  'electron/fakeLlamaServer.mjs',
]
const TESTS = ['**/*.test.*', '**/*.spec.*', 'src/test/**', ...TEST_SUPPORT]

/** Callees whose string arguments never reach the player. A dotted prefix matches too (`foo.t` for `t`). */
const DEVELOPER_CALLEES = [
  // Translation and the one marked helper for fixed English (src/lib/fixedEnglish.ts).
  't', 'i18n(ext)?\\.\\w+', 'useTranslation', 'getFixedT', 'fixedEnglish',
  // Logging and thrown developer errors.
  'console\\.\\w+', 'log(ger)?\\.\\w+', 'debug', '([A-Z]\\w*)?Error', 'assert\\w*', 'invariant',
  // Class names, keys, storage, DOM and protocol.
  'cn', 'clsx', 'cva', 'twMerge',
  'require', 'import', 'addEventListener', 'removeEventListener', 'dispatchEvent', 'postMessage',
  'getElementById', 'querySelector(All)?', 'closest', 'matches', 'createElement', 'getAttribute', 'setAttribute', 'removeAttribute', 'hasAttribute',
  '(local|session)Storage\\.\\w+', 'getItem', 'setItem', 'removeItem',
  'includes', 'indexOf', 'lastIndexOf', 'startsWith', 'endsWith', 'split', 'replace(All)?', 'match(All)?', 'search', 'padStart', 'padEnd',
  'JSON\\.\\w+', 'RegExp', 'URL', 'URLSearchParams', 'DOMException', 'Intl\\.\\w+', 'Symbol', 'Symbol\\.for', 'fetch\\w*', 'matchMedia',
  'Object\\.getOwnPropertyDescriptor', 'fieldPath', 'getData',
  // Analytics step ids.
  'sendFunnelStep',
  // A request's query parameters.
  '(params|query|searchParams)\\.set',
  // The desktop shell's paths, files, hashes, child processes and HTTP headers.
  'path\\.\\w+', 'fs\\.\\w+', 'crypto\\.\\w+', 'spawn', 'execFile', 'fork', 'digest', 'setHeader', 'setEncoding',
  // Event names and lookup keys; `set` and `emit` stay checked, since their values can be player text.
  'on', 'off', 'once', 'has', 'get', 'delete',
]

/** Attributes whose value is never text the player reads. */
const DEVELOPER_ATTRIBUTES = [
  'className', 'class', 'style', 'id', 'key', 'ref', 'type', 'role', 'htmlFor', 'name', 'value', 'href', 'src', 'srcSet', 'rel', 'target',
  'autoComplete', 'inputMode', 'enterKeyHint', 'method', 'accept', 'form', 'lang', 'dir', 'viewBox', 'd', 'fill', 'stroke', 'strokeLinecap', 'strokeLinejoin', 'overflow',
  'data-[\\w-]+', 'aria-(hidden|controls|describedby|labelledby|live|atomic|haspopup|expanded|current|orientation|autocomplete|owns|activedescendant|sort|relevant)',
  'variant', 'size', 'side', 'align', 'orientation', 'mode', 'tone', 'icon', 'as', 'layout', 'sizes', 'loading', 'decoding', 'crossOrigin',
  'position', 'placement',
]

/** Layout props whose destructured default is never text: `({ align = 'center' })`. */
const LAYOUT_PROPS = ['variant', 'size', 'side', 'align', 'orientation', 'position', 'placement', 'mode', 'tone', 'layout', 'wrap']

/** Bare Tailwind utilities: a class list may hold them after its first token. */
const BARE_UTILITIES = [
  'flex', 'grid', 'block', 'inline', 'contents', 'hidden', 'relative', 'absolute', 'fixed', 'sticky', 'static', 'rounded', 'border', 'underline',
  'truncate', 'italic', 'uppercase', 'lowercase', 'capitalize', 'shadow', 'outline', 'ring', 'grow', 'shrink', 'transform', 'transition', 'invisible',
  'visible', 'isolate', 'group', 'peer', 'container', 'antialiased',
].join('|')
/** One class token: word characters, variants, arbitrary values in brackets. */
const CLASS_CHARS = '[\\w:[\\]/.%#!&>(),+*=-]'

/** Strings that are never words: no letter, keys, routes, ids, class lists, protocol values. */
const NOT_WORDS = [
  /^[^\p{L}]*$/u, // numbers, punctuation, symbols, emoji
  // camelCase, dotted, kebab, snake keys and routes; one way to match each string, so a long base64 value stays linear
  /^[a-z][a-z0-9]*[A-Z.:_/-][a-zA-Z0-9]+([.:_/-][a-zA-Z0-9]+)*$/,
  /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/, // CONSTANT_CASE
  /^[#/.]\S*$/, // routes, hashes, paths, file extensions
  /^[\w+.-]+:\/\/\S*$/, // URLs
  /^(application|text|image|audio|video|font)\/[\w.+-]+$/, // MIME types
  // Class lists: lowercase tokens, each later one with a dash, a variant, a bracket or a bare utility's name.
  new RegExp(`^[!a-z[-]${CLASS_CHARS}*(\\s+([!a-z0-9[-]${CLASS_CHARS}*[:[-]${CLASS_CHARS}*|${BARE_UTILITIES}))+$`),
  /^-{1,2}[a-z][a-z0-9-]*$/, // a negative utility, an id suffix, a CSS custom property
  /^[a-z][a-z0-9]*(-[a-z0-9]+)*-$/, // an id prefix
  /^[a-z][\w-]*-\[[^\s\]]+\]$/, // one utility with an arbitrary value
  /^\[[a-z-]+:[^\s]+\]$/, // one arbitrary property
  /^(var|calc|min|max|clamp)\($/, // the start of a CSS function
  /^(Formamorph( AI)?|Formaquestion|Patreon|GitHub|CUDA|Vulkan|HTTP)$/, // a brand or product name alone; a sentence that holds one still moves
  /^(\\([nrt0]|u[\da-fA-F]{4}|u\{[\da-fA-F]+\})|[^\p{L}\\])*$/u, // escapes and marks only: a template's raw `\n` or `\u0000`
  /^FORMAMORPH_[a-zA-Z0-9]+$/, // a storage key
  /^X-Formamorph-[A-Za-z-]+$/, // a request or response header of our own
  /^_[a-z][a-zA-Z0-9]*$/, // the suffix of a prefixed storage key: `${APP_ID}_revealFade`
  /^data:(image|audio|video|application)\/[\w.+-]+;base64,$/, // the head of a data URL
  // A CSS color, easing, filter or transform call with numeric arguments, whole or up to a value.
  /^(rgba?|hsla?|cubic-bezier|blur|translate[XY]?)\(([\d\s.,%-]|px|rem|em|deg)*\)?$/,
  /^m?s\s+cubic-bezier\([\d\s.,-]*\)$/, // a duration's unit and its easing
  /^[Mm]\s*-?\d([\d\s.,-]|[AaCcHhLlMmQqSsTtVvZz](?![A-Za-z]))*$/, // SVG path data
  /^[\s,*+()-]*\d*\.?\d+(px|rem|em|dvh|vh|vw)[\s,*+()-]*$/, // a CSS length
]

/** Inline-style properties; the plugin reads only the name of an assigned property (`el.style.width = …`). */
const STYLE_PROPERTIES = [
  'cssText', 'display', 'width', 'minWidth', 'maxWidth', 'height', 'paddingLeft', 'transform', 'transition', 'outline', 'outlineOffset', 'animationDuration',
  'position', 'left', 'top', 'overflow', 'pointerEvents', 'transformOrigin', 'willChange', 'clipPath',
  'gridColumn', 'gridRow', 'gridTemplateColumns', 'gridTemplateRows',
  // A Web Animations option beside its keyframes.
  'easing',
]

/** Object keys whose value is never text the player reads. */
const DEVELOPER_PROPERTIES = [
  '[A-Z_]+', 'id', 'key', 'value', 'type', 'kind', 'className', 'variant', 'size', 'role', 'mode', 'tone', 'icon', 'route', 'path', 'href', 'src', 'url', 'namespace', 'ns', 'storageKey',
  'displayName', 'glyph', '--[\\w-]+', ...STYLE_PROPERTIES,
  // A request's method and its header names; a worker message's command; a JSON Schema's required field names.
  'method', 'Authorization', 'cmd', 'required',
  // Script code a template inserts, and a script API member's type in completions.
  'code', 'detail',
  // The desktop shell's engine backend, install phase and device pick ids, and a child process's or file's options.
  'backend', 'phase', 'origin', 'stdin', 'stdio', 'flags',
]

export const LITERAL_GUARD_OPTIONS = {
  framework: 'react',
  mode: 'all',
  'should-validate-template': true,
  message: 'Inline player-facing text: move it to the catalog, or exempt it by name (src/i18n/README.md, "The literal guard")',
  words: { exclude: NOT_WORDS },
  'jsx-components': { include: [], exclude: ['Trans', 'code', 'pre', 'kbd', 'style'] },
  'jsx-attributes': { include: [], exclude: DEVELOPER_ATTRIBUTES },
  callees: { include: [], exclude: DEVELOPER_CALLEES },
  'object-properties': { include: [], exclude: DEVELOPER_PROPERTIES },
  // An error class's `name`.
  'class-properties': { include: [], exclude: ['displayName', 'name'] },
}

/** A regex as an esquery literal; esquery ends a regex at any `/`, so slashes go in as `\x2F`. */
const esRegex = (source, flags = '') => `/${source.replaceAll('\\/', '\\x2F').replaceAll('/', '\\x2F')}/${flags}`
const anyOf = (patterns) => `^(?:${patterns.join('|')})$`
const PLAIN_CALLEES = DEVELOPER_CALLEES.filter((pattern) => !pattern.includes('\\.'))
const DOTTED_CALLEES = DEVELOPER_CALLEES.filter((pattern) => pattern.includes('\\.')).map((pattern) => pattern.split('\\.'))

/** The plugin's exemptions as esquery contexts: a string inside any of these passes. */
const EXEMPT_CONTEXTS = [
  ...['CallExpression', 'NewExpression'].flatMap((call) => [
    `${call}[callee.name=${esRegex(anyOf(PLAIN_CALLEES))}] *`,
    `${call}[callee.property.name=${esRegex(anyOf(PLAIN_CALLEES))}] *`,
    ...DOTTED_CALLEES.map(([object, property]) => `${call}[callee.object.name=${esRegex(anyOf([object]))}][callee.property.name=${esRegex(anyOf([property]))}] *`),
  ]),
  `JSXAttribute[name.name=${esRegex(anyOf(DEVELOPER_ATTRIBUTES))}] *`,
  `JSXElement[openingElement.name.name=${esRegex(anyOf(LITERAL_GUARD_OPTIONS['jsx-components'].exclude))}] *`,
  `Property[key.name=${esRegex(anyOf(DEVELOPER_PROPERTIES))}] *`,
  `Property[key.value=${esRegex(anyOf(DEVELOPER_PROPERTIES))}] *`,
  // A destructured layout prop's default: `({ align = 'center' })`.
  `Property[key.name=${esRegex(anyOf(LAYOUT_PROPS))}] > AssignmentPattern *`,
  'Property > Literal.key',
  'BinaryExpression[operator!="+"] *',
  'SwitchCase > Literal',
  'MemberExpression > Literal',
  'TSLiteralType *',
  'TSEnumMember *',
  'ImportExpression *',
]

/** A word pattern's body without its `^…$` anchors. */
const unanchored = (pattern) => {
  if (!pattern.source.startsWith('^') || !pattern.source.endsWith('$')) throw new Error(`NOT_WORDS entry needs ^…$: ${pattern}`)
  return pattern.source.slice(1, -1)
}

/** A string with a letter that no word pattern exempts; the plugin trims a string before its word check. */
const playerText = (field) => [
  `[${field}=/\\p{L}/u]`,
  ...NOT_WORDS.map((pattern) => `:not([${field}=${esRegex(`^\\s*(?:${unanchored(pattern)})\\s*$`, pattern.flags)}])`),
  ...EXEMPT_CONTEXTS.map((context) => `:not(${context})`),
].join('')

/**
 * The plugin skips every string under an all-caps declaration (`const LABELS = …`), in a default value
 * (`({ title = 'Load Game' })`), and in a native element's attributes other than its five text ones
 * (`<button onClick={() => toast('Saved')}>`). No option changes that, so these selectors cover all three.
 */
const HIDDEN_SCOPES = [
  'VariableDeclarator[id.name=/^[A-Z_-]+$/]',
  'AssignmentPattern',
  `JSXOpeningElement[name.name=${esRegex(anyOf(DOM_TAGS))}] > JSXAttribute:not([name.name=/^(placeholder|alt|aria-label|value|title)$/])`,
]
export const HIDDEN_LITERAL_SELECTORS = HIDDEN_SCOPES.flatMap((scope) =>
  [['Literal', 'value'], ['TemplateElement', 'value.raw'], ['JSXText', 'value']].map(([node, field]) => ({
    selector: `${scope} ${node}${playerText(field)}`,
    message: LITERAL_GUARD_OPTIONS.message,
  })),
)

/** An ESLint disable directive with no `-- reason` after its rule list. */
const DIRECTIVE = /^\s*eslint-disable(-next-line|-line)?(\s|$)/
// ESLint splits a directive's reason off on `\s-{2,}\s`.
const REASON = /\s-{2,}\s+\S/

export const disableNeedsReasonRule = {
  meta: {
    type: 'problem',
    docs: { description: 'Require a reason on every ESLint disable directive.' },
    schema: [],
    messages: { noReason: 'Give this disable a reason: `eslint-disable-next-line <rule> -- <why>`.' },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (DIRECTIVE.test(comment.value) && !REASON.test(comment.value)) {
            context.report({ loc: comment.loc, messageId: 'noReason' })
          }
        }
      },
    }
  },
}

const literalGuard = { rules: { 'disable-needs-reason': disableNeedsReasonRule } }

/**
 * Two flat-config blocks per line that is on. A later block replaces `no-restricted-syntax` whole, so where
 * the root config checks raw text sizes, the guard's block repeats those selectors.
 */
export function literalGuardConfig(areas = LITERAL_GUARD_AREAS) {
  return areas
    .filter((area) => area.on)
    .flatMap((area) => {
      const block = {
        files: area.files,
        ignores: [...(area.ignores ?? []), ...TESTS, ...DEV_ONLY, ...VENDORED, ...PROMPT_COPY, ...SAMPLE_WORLD, ...ENGLISH_MODEL_DATA, ...CODE_TEXT, ...STAFF_ONLY, ...ENGLISH_GUIDE],
        // Type info lets a string that a union type names (`variant="ghost"`) pass.
        languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
        plugins: { i18next, 'literal-guard': literalGuard },
      }
      const rules = (selectors) => ({
        'i18next/no-literal-string': ['error', LITERAL_GUARD_OPTIONS],
        'literal-guard/disable-needs-reason': 'error',
        'no-restricted-syntax': ['error', ...selectors],
      })
      return [
        { ...block, name: `literal-guard/${area.ticket}`, ignores: [...block.ignores, RAW_TEXT_SIZE_FILES], rules: rules(HIDDEN_LITERAL_SELECTORS) },
        {
          ...block,
          name: `literal-guard/${area.ticket}/raw-text-size`,
          files: area.files.map((glob) => [glob, RAW_TEXT_SIZE_FILES]),
          rules: rules([...RAW_TEXT_SIZE_SELECTORS, ...HIDDEN_LITERAL_SELECTORS]),
        },
      ]
    })
}
