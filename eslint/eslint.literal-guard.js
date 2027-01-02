import path from 'node:path'
import i18next from 'eslint-plugin-i18next'
import { DOM_TAGS } from 'eslint-plugin-i18next/lib/constants.js'
import { RAW_TEXT_SIZE_FILES, RAW_TEXT_SIZE_SELECTORS } from './eslint.raw-text-size.js'

/**
 * The literal guard: inline player-facing text fails the lint in every file of the three client surfaces.
 * src/i18n/README.md ("The literal guard") says how to exempt a string.
 */

/** The client surfaces, each guarded whole. */
export const LITERAL_GUARD_SURFACES = [
  { surface: 'game', files: ['src/**'] },
  { surface: 'site', files: ['site/**'] },
  { surface: 'shell', files: ['electron/**'] },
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

/** The catalog's own code: language tags, namespace names, catalog globs and format options, no sentence. */
export const CATALOG_CODE = [
  'src/i18n/{app,formatLocale,instance,siteStart,workerStart}.ts',
  'src/i18n/nonUiCatalogFiles.mjs',
  'electron/{shellLanguage,uiLanguage,generatedLanguage,formatLocaleRule}.cjs',
]

/** Third-party code copied into the repo: no string in it is text. */
export const VENDORED = ['src/components/game/statusGlyphs/animate-ui/**']

/** Formaquestion's prompt text, tool descriptions and tool results: only the model reads them (spec Q7, Q15). */
const HELP_PROMPT_COPY = [
  'src/lib/formaquestion/{helpPrompt,helpCodeRider,helpWorldRules,helpIntent,helpPicks,helpRoll,helpFace,helpCodeTest}.ts',
  'src/lib/formaquestion/{docsLookup,gameWorld,storySoFar,helpCreate,surfaceHint,generalKnowledge,entityBlock,openItemPage,ownedPlaceholders,tabList}.ts',
  'src/lib/formaquestion/worldKinds/*.ts',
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
  // The Effects block and the following rules of the turn prompt.
  'src/lib/{effectsContext,entityFollowing}.ts',
  // The story planner's world index, record blocks, reply reading and name filter.
  'src/lib/storyPlanning/{recordIndex,planRecords,fullRecords,planReply,hiddenNames}.ts',
]

/**
 * Script rewrites, sandbox source and record field paths, and the welcome intros' shaders, fonts and paint: every
 * string in them is code.
 */
export const CODE_TEXT = ['src/components/intro/**/*.ts', 'src/lib/{chipFields,chipWorld,placeholderScriptUses}.ts', 'src/lib/tools/toolTextMigration.ts', 'src/lib/{statCodeExecutor,statWriteReaders,sandboxRules}.ts']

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
  // The name matcher's regexes and English function words over narration.
  'src/lib/entityMatch.ts',
]

/** Screens only staff can open: they stay English (spec Q9). A file joins once every place that renders it checks for staff. */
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

/** The bundled help topics, the guide's page ids and checks, and the changelog reader: guide text stays English (spec Q15). */
export const ENGLISH_GUIDE = ['src/lib/helpTopics.ts', 'src/lib/docs/{docsChecks,changelogSlice}.ts']

/** Test support outside test files: only tests import these. */
const TEST_SUPPORT = [
  'src/lib/storyPlanning/testScene.ts',
  'src/lib/actionListRunnerFakePort.ts',
  'src/lib/turnPipeline/{turnTestInputs,parityTestInputs,turnLandingFakePort,statRerollFakePort}.ts',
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
  // Why a panel reports no open item to Formaquestion, for developers (src/lib/formaquestion/worldKinds/skips.ts).
  'temporarySkip',
  // Why a list of fields leaves one out, for developers (src/lib/formaquestion/worldKinds/skips.ts).
  'skip',
  // A failed Script landing's console label; the player sees the toast's catalog sentence (src/lib/chainFailure.ts).
  'reportChainFailure', 'landsNothing',
  // Logging and thrown developer errors.
  // The built-in error classes only: an error class of our own is checked, since a player can read its message.
  'console\\.\\w+', 'log(ger)?\\.\\w+', 'debug', '(Type|Range|Syntax|Reference|Aggregate)?Error', 'assert\\w*', 'invariant',
  // The backup scanner's parse errors: its reader shows a catalog sentence per class, never the message.
  'Backup(Syntax|Shape)Error',
  // Class names, keys, storage, DOM and protocol.
  'cn', 'clsx', 'cva', 'twMerge',
  'require', 'import', 'addEventListener', 'removeEventListener', 'dispatchEvent', 'postMessage',
  'getElementById', 'querySelector(All)?', 'closest', 'matches', 'createElement', 'getAttribute', 'setAttribute', 'removeAttribute', 'hasAttribute',
  '(local|session)Storage\\.\\w+', 'getItem', 'setItem', 'removeItem',
  'includes', 'indexOf', 'lastIndexOf', 'startsWith', 'endsWith', 'split', 'replace(All)?', 'match(All)?', 'search', 'padStart', 'padEnd',
  'JSON\\.\\w+', 'RegExp', 'URL', 'URLSearchParams', 'DOMException', 'Intl\\.\\w+', 'Symbol', 'Symbol\\.for', 'fetch\\w*', 'matchMedia',
  'Object\\.getOwnPropertyDescriptor', 'fieldPath', 'fieldFrame', 'fieldHolds', 'getData',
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
  'position', 'placement', 'preserveAspectRatio',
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
  // A color from theme properties, alone or mixed: `hsl(var(--primary))`, `color-mix(in oklab, var(--a) 60%, var(--b))`.
  /^(color-mix\(in [a-z]+, )?([\s,%\d.]|(hsla?|rgba?)\(var\(--[\w-]+\)\)|var\(--[\w-]+\))+\)?$/,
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
  'animationDelay', 'borderColor',
]

/** Object keys whose value is never text the player reads. */
const DEVELOPER_PROPERTIES = [
  '[A-Z_]+', 'id', 'key', 'value', 'type', 'kind', 'className', 'variant', 'size', 'role', 'mode', 'tone', 'icon', 'route', 'path', 'href', 'src', 'url', 'namespace', 'ns', 'storageKey',
  'displayName', 'glyph', '--[\\w-]+', ...STYLE_PROPERTIES,
  // A request's method and its header names; a worker message's command and op; a JSON Schema's required field names.
  'method', 'Authorization', 'cmd', 'op', 'required',
  // A dictionary scan's region id.
  'region',
  // Script code a template inserts, and a script API member's type in completions.
  'code', 'detail',
  // The desktop shell's engine backend, install phase and device pick ids, and a child process's or file's options.
  'backend', 'phase', 'origin', 'stdin', 'stdio', 'flags',
  // The attribute names a MutationObserver watches.
  'attributeFilter',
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

/** An exempt call's own arguments; a function inside them is checked like any other code. */
const callArguments = (call) => `:matches(${call} *):not(${call} :function *)`

/** Calls to a developer callee, as esquery selectors. */
export const DEVELOPER_CALLS = ['CallExpression', 'NewExpression'].flatMap((call) => [
  `${call}[callee.name=${esRegex(anyOf(PLAIN_CALLEES))}]`,
  `${call}[callee.property.name=${esRegex(anyOf(PLAIN_CALLEES))}]`,
  ...DOTTED_CALLEES.map(([object, property]) => `${call}[callee.object.name=${esRegex(anyOf([object]))}][callee.property.name=${esRegex(anyOf([property]))}]`),
])

/** The plugin's exemptions as esquery contexts: a string inside any of these passes. */
const EXEMPT_CONTEXTS = [
  ...DEVELOPER_CALLS.map(callArguments),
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
/** `no-restricted-syntax` entries for the player text inside each scope. */
export const literalSelectorsIn = (scopes) => scopes.flatMap((scope) =>
  [['Literal', 'value'], ['TemplateElement', 'value.raw'], ['JSXText', 'value']].map(([node, field]) => ({
    selector: `${scope} ${node}${playerText(field)}`,
    message: LITERAL_GUARD_OPTIONS.message,
  })),
)
export const HIDDEN_LITERAL_SELECTORS = literalSelectorsIn(HIDDEN_SCOPES)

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

const DEVELOPER_CALLEE = new RegExp(`^(?:.*\\.)?(?:${DEVELOPER_CALLEES.join('|')})$`)
const calleeOf = (node) => {
  if (node.type === 'TaggedTemplateExpression') return node.tag
  return node.type === 'CallExpression' || node.type === 'NewExpression' ? node.callee : undefined
}

/** True when `node` sits in an exempt call with no function between them. */
const inDeveloperCall = (sourceCode, node) => {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type.endsWith('FunctionExpression') || parent.type === 'FunctionDeclaration') return false
    const callee = calleeOf(parent)
    if (callee && DEVELOPER_CALLEE.test(sourceCode.getText(callee))) return true
  }
  return false
}

const pluginRule = i18next.rules['no-literal-string']

/**
 * The plugin's rule with its callee exemption narrowed to the call's own arguments. The plugin skips every
 * string under an exempt call, a handler's body included, so the guard runs it with no callee exemption
 * and drops the reports this one covers.
 */
export const noLiteralStringRule = {
  meta: pluginRule.meta,
  create(context) {
    const options = { ...context.options[0], callees: { include: [], exclude: [] } }
    const narrowed = Object.create(context, {
      options: { value: [options] },
      report: { value: (descriptor) => inDeveloperCall(context.sourceCode, descriptor.node) || context.report(descriptor) },
    })
    return pluginRule.create(narrowed)
  },
}

/** Registered under the plugin's name, so a disable comment names `i18next/no-literal-string`. */
const i18nextNarrowed = { ...i18next, rules: { ...i18next.rules, 'no-literal-string': noLiteralStringRule } }

/**
 * Two flat-config blocks per surface. A later block replaces `no-restricted-syntax` whole, so where
 * the root config checks raw text sizes, the guard's block repeats those selectors.
 */
export function literalGuardConfig(surfaces = LITERAL_GUARD_SURFACES) {
  return surfaces
    .flatMap((surface) => {
      const block = {
        files: surface.files,
        ignores: [...TESTS, ...DEV_ONLY, ...VENDORED, ...PROMPT_COPY, ...SAMPLE_WORLD, ...ENGLISH_MODEL_DATA, ...CODE_TEXT, ...STAFF_ONLY, ...ENGLISH_GUIDE, ...CATALOG_CODE],
        // Type info lets a string that a union type names (`variant="ghost"`) pass.
        languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: path.resolve(import.meta.dirname, '..') } },
        plugins: { i18next: i18nextNarrowed, 'literal-guard': literalGuard },
      }
      const rules = (selectors) => ({
        'i18next/no-literal-string': ['error', LITERAL_GUARD_OPTIONS],
        'literal-guard/disable-needs-reason': 'error',
        'no-restricted-syntax': ['error', ...selectors],
      })
      return [
        { ...block, name: `literal-guard/${surface.surface}`, ignores: [...block.ignores, RAW_TEXT_SIZE_FILES], rules: rules(HIDDEN_LITERAL_SELECTORS) },
        {
          ...block,
          name: `literal-guard/${surface.surface}/raw-text-size`,
          files: surface.files.map((glob) => [glob, RAW_TEXT_SIZE_FILES]),
          rules: rules([...RAW_TEXT_SIZE_SELECTORS, ...HIDDEN_LITERAL_SELECTORS]),
        },
      ]
    })
}
