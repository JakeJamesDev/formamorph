import { Linter } from 'eslint';
import { existsSync, globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import config from './eslint.config.js';
import { LITERAL_GUARD_AREAS, LITERAL_GUARD_OPTIONS, literalGuardConfig } from './eslint.literal-guard.js';

const GUARD = 'i18next/no-literal-string';
const REASON = 'literal-guard/disable-needs-reason';
/** A hit of the guard's own `no-restricted-syntax` selectors. */
const HIDDEN = 'hidden';
const PILOT = 'src/components/modals/LoadGameDialog.tsx';
const SOURCE = /\.[cm]?[jt]sx?$/;
// A project load per file is slow, so only the typed row loads it; the repo's one type-aware rule goes off with it.
const UNTYPED: Linter.Config = { languageOptions: { parserOptions: { projectService: false, project: false } }, rules: { 'formamorph/no-raw-entity-places': 'off' } };

/** The guard's findings for `code` at `filename`, through the repo config; `typed` loads the TypeScript project. */
const lint = (code: string, filename: string, { typed = false, configs = config as Linter.Config[] } = {}) => {
  const messages = new Linter({ configType: 'flat' }).verify(code, typed ? configs : [...configs, UNTYPED], { filename });
  const fatal = messages.find((message) => message.fatal);
  if (fatal) throw new Error(`${filename}: ${fatal.message}`);
  return messages.flatMap((message) => {
    if (message.ruleId === GUARD || message.ruleId === REASON) return [message.ruleId];
    return message.ruleId === 'no-restricted-syntax' && message.message === LITERAL_GUARD_OPTIONS.message ? [HIDDEN] : [];
  });
};

describe('the literal guard in a covered file', () => {
  it.each([
    ['JSX text', `export const SaveRow = () => <p>Your saves are here.</p>;\n`],
    ['an expression in JSX', `export const SaveRow = ({ n }: { n?: string }) => <p>{n ?? 'Unnamed save'}</p>;\n`],
    ['a prop', `export const SaveRow = () => <Tip tip="Drag to reorder"><b /></Tip>;\n`],
    ['an aria label', `export const SaveRow = ({ n }: { n: string }) => <button aria-label={\`Delete save “\${n}”\`} />;\n`],
    ['a handler', `export const SaveRow = () => <Button onClick={() => setMessage('Loading the save…')} />;\n`],
    ['a toast headline', `export const a = (error: unknown) => toastError(error, { headline: "Couldn't load the save." });\n`],
    ['a plain module', `export const cause = 'This isn\\'t a valid save file.';\n`],
    ['a single word', `export const SaveRow = () => <Button>OK</Button>;\n`],
    ['a lowercase fallback', `export const name = (n?: string) => \`\${n || 'save'}.json\`;\n`],
    ['a lowercase word with dots', `export const note = 'loading...';\n`],
    ['a status message', `export const a = { status: 'Saving your game' };\n`],
    ['a value passed to set', `export const a = (m: Map<string, string>) => m.set('note', 'Saved to disk');\n`],
    ['a lowercase phrase with a word that is no utility', `export const a = 'flex the muscle';\n`],
    ['a plural suffix', `export const a = (n: number) => \`option\${n === 1 ? '' : 's'}\`;\n`],
    ['a unit with no number', `export const a = 'px';\n`],
    ['a sentence that holds a brand name', `export const a = 'Patreon is linked.';\n`],
    ['a brand name inside a longer label', `export const a = 'Link Patreon';\n`],
    ['a sentence that holds a product name', `export const a = 'Formamorph AI is on.';\n`],
    ['a common word that also names a product', `export const a = ['Metal', 'CPU'];\n`],
    ['a sentence that opens like a CSS call', `export const a = 'blur(the edges) to hide it';\n`],
    ['a word that starts with M and a digit', `export const a = 'M3 Max';\n`],
    ['a bracketed note that is no property', `export const a = '[Note: read the map]';\n`],
    ['a sentence that opens with HTTP', `export const a = 'HTTP is down for now';\n`],
    ['a word after an escape', `export const a = (x: string) => \`\${x}\\nSaved to disk\`;\n`],
    ['a sentence that opens with a storage key prefix', `export const a = 'FORMAMORPH_ keys hold your saves';\n`],
    ['a markdown sentence in underscores', `export const a = '_No release notes._';\n`],
    ['a value set on a map named like a request', `export const a = (cache: Map<string, string>) => cache.set('note', 'Saved to disk');\n`],
  ])('fails on %s', (_form, code) => {
    expect(lint(code, PILOT)).toContain(GUARD);
  });

  it.each([
    ['a console message', `console.error('Error loading saves:', 1);\n`],
    ['a thrown developer error', `throw new Error('Missing save id');\n`],
    ['class names and a test id', `export const SaveRow = () => <div className="flex items-center" data-testid="save-row" id="save-list" />;\n`],
    ['a class list through cn', `export const c = cn('text-label opacity-70', 'py-6');\n`],
    ['a key, a route and a storage key', `export const a = [t('game.loadGame.title'), '#dev?modal=menu', 'FORMAMORPH_SAVE_KEY', localStorage.getItem('saveOrder')];\n`],
    ['a protocol value', `export const a = { type: 'saveImport', kind: 'folder' };\n`],
    ['an option id', `export const a = (label: string) => [{ value: 'precall', label }];\n`],
    ['a comparison', `export const a = (k: string) => k === 'Escape';\n`],
    ['the marked helper for fixed English', `import { fixedEnglish } from '@/lib/fixedEnglish';\nexport const PROMPT_LINE = fixedEnglish('The player opens the save list.');\n`],
    ['punctuation and numbers', `export const a = [' · ', '…', '100%', '—'];\n`],
    ['a disable with a reason', `// eslint-disable-next-line ${GUARD} -- a fixture name the player never reads\nexport const a = 'Fixture save';\n`],
    ['a display name', `export const SaveRow = () => null;\nSaveRow.displayName = 'SaveRow';\n`],
    ['inline style writes', `export const a = (el: HTMLElement) => { el.style.transform = 'translateX(4px)'; el.style.transition = 'none'; };\n`],
    ['a style object and an animation option', `export const a = (el: HTMLElement) => [Object.assign(el.style, { position: 'absolute', pointerEvents: 'none', clipPath: 'inset(0px round 4px)', gridRow: 'span 2' }), { easing: 'linear' }];\n`],
    ['a class list with arbitrary values and bare utilities', `export const a = 'max-sm:top-[calc(var(--app-top,0px)+env(safe-area-inset-top))] relative flex [&>:not(h2)]:-my-4';\n`],
    ['a negative utility and an id suffix', `export const a = (id: string) => ['-my-4', \`\${id}-listbox\`];\n`],
    ['one utility with an arbitrary value', `export const a = 'leading-[2.75rem]';\n`],
    ['a CSS value', `export const a = (v: string) => [\`var(\${v}, 0px)\`, \`calc(\${v} * -1)\`, '200px'];\n`],
    ['a style element', 'export const Spin = () => <style>{`@keyframes spin { to { transform: rotate(1turn) } }`}</style>;\n'],
    ['a clipboard format', `export const a = (e: ClipboardEvent) => e.clipboardData?.getData('text');\n`],
    ['a funnel step id', `export const a = (from: string) => sendFunnelStep(\`\${from}_see_levels\`);\n`],
    ['a brand or product name alone', `export const a = ['Formamorph', 'Formamorph AI', 'Formaquestion', 'Patreon', 'GitHub', 'CUDA', 'Vulkan'];\n`],
    ['a field path and a property descriptor', `export const a = [fieldPath('rows', 'enabled'), Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')];\n`],
    ['CSS color, easing, filter and transform calls', `export const a = (v: number, c: string) => ['rgba(190, 70, 30, 0)', \`rgba(\${c}, \${v})\`, \`rgba(255, 215, 140, \${v})\`, 'cubic-bezier(0.42, 0, 1, 1)', \`cubic-bezier(0.25, \${v}, 0.25, 1)\`, 'blur(6px)', \`translateX(\${v}%)\`];\n`],
    ['a duration with its easing', `export const a = (p: string, ms: number) => \`\${p} \${ms}ms cubic-bezier(0.2, 0, 0, 1)\`;\n`],
    ['SVG presentation attributes', `export const Icon = () => <svg overflow="visible"><path strokeLinecap="round" strokeLinejoin="round" /></svg>;\n`],
    ['a glyph key', `export const a = { glyph: 'hourglass' };\n`],
    ['one arbitrary property', `export const a = '[mask-image:linear-gradient(to_bottom,black_2rem,transparent_calc(100%_-_1rem))]';\n`],
    ['an id prefix', `export const a = (id: string) => [\`setup-option-\${id}\`, \`persona-\${id}\`];\n`],
    ['SVG path data',`export const a = ['M12 22v-8.3a4 4 0 0 0-1.172-2.872L3 3', 'M19 17V5a2 2 0 0 0 -2 -2H4'];\n`],
    ['a field path and a property descriptor',`export const a = [fieldPath('rows', 'enabled'), Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')];\n`],
    ['a request method, an auth header and a worker command', `export const a = (t: string) => [{ method: 'POST', headers: { Authorization: \`Bearer \${t}\` } }, { cmd: 'load' }];\n`],
    ['the required names of a JSON Schema', `export const a = { required: ['operations', 'item'] };\n`],
    ['script code and a code type beside help', `export const a = { code: \`return self.value + 1; // Add one\`, detail: '(minutes) => void' };\n`],
    ['an error name as a class field', `export class LoadError extends Error { override name = 'LoadError'; }\n`],
    ['a DOMException', `export const a = () => new DOMException('Aborted', 'AbortError');\n`],
    ['a data URL head', `export const a = (b: string) => \`data:image/png;base64,\${b}\`;\n`],
    ['an HTTP status', `export const a = (s: number) => \`HTTP \${s}\`;\n`],
    ['a prefixed storage key', `declare const APP_ID: string;\nexport const a = [\`\${APP_ID}_revealFade\`, \`\${APP_ID}_genTopP\`];\n`],
    ['query parameters', `export const a = (params: URLSearchParams, query: URLSearchParams, u: URL) => [params.set('state', 'pending'), query.set('search', 'x'), u.searchParams.set('sort', 'newest')];\n`],
    ['the desktop shell paths, files, hashes, child processes and headers', `declare const path: any, fs: any, crypto: any, res: any, spawn: any, execFile: any, fork: any;\nexport const a = (h: any) => [path.join('models', 'cache'), fs.openSync('a', 'r+'), crypto.createHash('sha256'), h.digest('hex'), spawn('ps', ['-A']), execFile('tar', ['-xmf']), fork('host', [], { stdio: 'inherit' }), res.setHeader('Access-Control-Allow-Methods', 'GET, POST'), res.setEncoding('utf8')];\n`],
    ['a backend, a phase, an origin and the standard streams', `export const a = [{ backend: 'vulkan', phase: 'verify', origin: 'manual' }, { stdin: 'pipe', stdio: 'ignore', flags: 'w' }];\n`],
    ['escapes in a template',`export const a = (x: string, y: string) => [\`\${x}\\n\${y}\`, \`\${x}\\u0000\${y}\`];\n`],
  ])('passes %s', (_form, code) => {
    expect(lint(code, PILOT)).toEqual([]);
  });

  it('reads a long base64 value in linear time', () => {
    // A key pattern that can split a run of letters many ways takes seconds here, doubling with each letter.
    const base64 = `d09G${'A'.repeat(40)}+/=${'AAAACYAAAAUC+/='.repeat(100)}`;
    const start = performance.now();
    expect(lint(`export const font = '${base64}';\n`, PILOT)).toContain(GUARD);
    expect(performance.now() - start).toBeLessThan(2000);
  }, 60_000);

  it('passes a value its union type names, with type info', () => {
    // A one-file project, so the row skips the whole-repo project load.
    const file = 'scripts/fixtures/literalGuard/kind.ts';
    const configs = [
      ...(config as Linter.Config[]),
      ...(literalGuardConfig([{ ticket: 'fixture', on: true, files: [file] }]) as Linter.Config[]),
      { files: [file], languageOptions: { parserOptions: { projectService: false, project: 'scripts/fixtures/literalGuard/tsconfig.json', tsconfigRootDir: process.cwd() } } },
    ];
    const code = readFileSync(file, 'utf8');
    expect(lint(code, file, { configs })).toContain(GUARD);
    expect(lint(code, file, { configs, typed: true })).toEqual([]);
  });

  // The plugin skips both places by design; the guard's own selectors cover them.
  it.each([
    ['an all-caps const with a sentence', `export const EMPTY_TIP = 'No saves for this world yet.';\n`],
    ['an all-caps label table', `const LABELS = { load: 'Load', remove: \`Delete save “\${n}”\` };\nexport { LABELS };\n`],
    ['JSX text under an all-caps const', `export const EMPTY = <p>No saves</p>;\n`],
    ['a default value', `export const Row = ({ title = 'Load Game' }: { title?: string }) => title;\n`],
    ['a parameter default named like an attribute', `export function row(align = 'Center the row') { return align; }\n`],
    ['a destructured default of a text prop', `export const Row = ({ name = 'New Character' }: { name?: string }) => name;\n`],
    ['a sentence under a style key outside an all-caps name', `export const LABELS = { cssText: 'ok', note: 'Saved to disk' };\n`],
    ['a default parameter', `export function row(title = 'Load Game') { return title; }\n`],
    ['a handler on a native element', `export const SaveRow = () => <button onClick={() => setMessage('Loading the save…')} />;\n`],
    ['a native element attribute', `export const SaveRow = () => <span aria-description="Your newest save" />;\n`],
    ['an option label beside its id', `export const THEMES = [{ value: 'light', label: 'Light' }];\n`],
  ])('fails on %s', (_form, code) => {
    expect(lint(code, PILOT)).toContain(HIDDEN);
  });

  it.each([
    ['an all-caps key', `export const SAVE_ORDER_KEY = 'formamorph.saveOrder';\n`],
    ['an all-caps class list', `export const ROW_CLASS = 'flex items-center gap-2';\n`],
    ['an all-caps class table', `export const TONES = { warn: 'bg-warning/10 text-warning', ok: '!px-2 md:py-1' };\n`],
    ['an all-caps table of protocol values', `export const MODES = { id: 'saves', type: 'folder' };\n`],
    ['an all-caps developer error', `export const MISSING = new Error('Missing save id');\n`],
    ['an all-caps class list through cn', `export const ROW = cn('flex', 'text-label opacity-70');\n`],
    ['an all-caps attribute', `export const ICON = <svg className="h-4 w-4" data-testid="save-icon" />;\n`],
    ['an all-caps type', `export const A: Record<'Load Game', number> = {} as never;\n`],
    ['a default class name', `export const Row = ({ className = 'flex items-center' }: { className?: string }) => className;\n`],
    ['a native element with developer attributes', `export const SaveRow = () => <button type="button" className="flex gap-2" onClick={() => go('#dev?modal=menu')} />;\n`],
    ['a default comparison', `export const row = (key: string, done = key === 'Escape') => done;\n`],
    ['a CSS custom property table', `export const THEME = { '--rdp-accent-color': 'hsl(var(--primary))', '--rdp-day-height': '2.25rem' };\n`],
    ['a destructured default named like an attribute', `export const Row = ({ align = 'center', placement = 'centered' }: { align?: string; placement?: string }) => align + placement;\n`],
    ['a destructured layout and wrap default', `export const Row = ({ layout = 'pages', wrap = 'block' }: { layout?: string; wrap?: string }) => layout + wrap;\n`],
    ['a live region on a native element', `export const Live = () => <div aria-live="polite" aria-atomic="true" />;\n`],
    ['an all-caps style object', `export const NO_BOX = { display: 'contents' };\n`],
    ['an all-caps table of option ids', `export const THEMES = [{ value: 'light' }, { value: 'dark' }];\n`],
    ['an all-caps storage key and header name', `export const DEVICE_KEY = 'FORMAMORPH_hostedAiDevice';\nexport const TURN_HEADER = 'X-Formamorph-Turn';\n`],
  ])('passes %s', (_form, code) => {
    expect(lint(code, PILOT)).toEqual([]);
  });

  // One real file of each Translation Corrections ticket, with an inline sentence put back.
  it.each([
    ['06', 'src/components/corrections/StringsList.tsx'],
    ['07', 'src/components/corrections/ReviewQueue.tsx'],
    ['08', 'src/components/menu/CorrectionPickHost.tsx'],
    ['09', 'src/components/menu/FlaggedPeople.tsx'],
    ['09', 'site/pages/TranslateCreditsPage.tsx'],
  ])('fails a sentence put back in a file of Translation Corrections ticket %s: %s', (_ticket, file) => {
    const source = `${readFileSync(file, 'utf8')}\nexport const putBack = 'Your saves are here.';\n`;
    const putBackLine = source.split('\n').length - 1;
    // Untyped, so only the put-back line is asserted: a string that passes by its type reads as text here.
    const messages = new Linter({ configType: 'flat' }).verify(source, [...(config as Linter.Config[]), UNTYPED], { filename: file });
    expect(messages.filter((message) => message.ruleId === GUARD).map((message) => message.line)).toContain(putBackLine);
  });

  it('keeps the raw text size check in a covered file', () => {
    const code = `export const SaveRow = () => <p className="text-xs" />;\n`;
    const messages = new Linter({ configType: 'flat' }).verify(code, [...(config as Linter.Config[]), UNTYPED], { filename: PILOT });
    expect(messages.some((message) => message.message.startsWith('Raw Tailwind text sizes'))).toBe(true);
  });

  it.each([
    ['no reason', `// eslint-disable-next-line ${GUARD}\nexport const a = 'Fixture save';\n`],
    ['an empty reason', `// eslint-disable-next-line ${GUARD} --\nexport const a = 'Fixture save';\n`],
    ['a reason ESLint reads as a rule name', `// eslint-disable-next-line ${GUARD} --why\nexport const a = 'Fixture save';\n`],
    ['a block disable', `/* eslint-disable ${GUARD} */\nexport const a = 'Fixture save';\n`],
    ['a line disable', `export const a = 'Fixture save'; // eslint-disable-line ${GUARD}\n`],
  ])('fails on a disable comment with %s', (_name, code) => {
    expect(lint(code, PILOT)).toContain(REASON);
  });
});

describe('the literal guard outside the covered files', () => {
  // No JSX, so it parses in a .ts file too.
  const code = `// eslint-disable-next-line no-console\nexport const message = 'Your saves are here.';\n`;

  it.each([
    ['a file in no line', 'src/i18n/app.ts'],
    ['a test of a covered file', 'src/components/modals/LoadGameDialog.test.tsx'],
  ])('passes %s', (_name, file) => {
    expect(lint(code, file)).toEqual([]);
  });

  // Only the named lines are on, whichever lines the repo config has on.
  const withOn = (...tickets: string[]) => [
    ...(config as Linter.Config[]).filter((block) => !block.name?.startsWith('literal-guard/')),
    ...(literalGuardConfig(LITERAL_GUARD_AREAS.map((area) => ({ ...area, on: tickets.includes(area.ticket) }))) as Linter.Config[]),
  ];
  const covered = (file: string, configs: Linter.Config[]) => lint(code, file, { configs }).includes(GUARD);

  it('covers the files of a line once that line is on', () => {
    const configs = withOn('09');
    expect(lint(code, 'src/views/GameViewer.tsx', { configs })).toEqual([REASON, GUARD]);
    expect(lint(code, 'src/views/WorldEditor.tsx', { configs })).toEqual([]);
  });

  it('passes a file on an off line while every other line is on', () => {
    const others = LITERAL_GUARD_AREAS.map((area) => area.ticket).filter((ticket) => ticket !== '23');
    expect(lint(code, 'site/main.tsx', { configs: withOn(...others) })).toEqual([]);
    expect(lint(code, 'site/main.tsx', { configs: withOn(...others, '23') })).toEqual([REASON, GUARD]);
  });

  // Rows that exercise braces, character classes and ignores through ESLint's own matcher.
  it.each([
    ['06', 'src/components/modals/SettingsModal.tsx', 'src/components/modals/MenuModal.tsx'],
    ['06', 'src/components/modals/ImageSetupGuide.tsx', 'src/components/modals/CreditsDialog.tsx'],
    ['07', 'src/components/modals/MenuModal.tsx', 'src/components/modals/SettingsModal.tsx'],
    ['07', 'src/components/modals/CreditsDialog.tsx', 'src/components/modals/HostedPresetStatus.tsx'],
    ['14', 'src/managers/EntityManager.tsx', 'src/managers/MediaPanels.tsx'],
    ['15', 'src/managers/MediaPanels.tsx', 'src/managers/EntityManager.tsx'],
    ['05', 'src/components/SortableWorldCard.tsx', 'src/components/ConfirmDialog.tsx'],
    ['20', 'src/lib/canvasDragSession.ts', 'src/lib/importFiles.ts'],
    ['21', 'src/lib/supporterContent.ts', 'src/lib/supporterCopy.ts'],
    ['10', 'src/components/menu/SignInDialog.tsx', 'src/components/menu/PublishModal.tsx'],
    ['19', 'src/lib/tools/a.ts', 'src/lib/testBench/a.ts'],
    ['10', 'src/components/menu/SignInDialog.tsx', 'src/components/menu/ReviewersTab.tsx'],
    ['10', 'src/components/menu/SignInDialog.tsx', 'src/components/menu/StorageTab.tsx'],
    ['23', 'site/pages/FeedbackPage.tsx', 'site/pages/TranslatePage.tsx'],
    ['translation-corrections', 'src/components/corrections/ReviewDetail.tsx', 'src/components/menu/StorageTab.tsx'],
    ['translation-corrections', 'src/components/corrections/wordDiff.ts', 'site/pages/FeedbackPage.tsx'],
    ['translation-corrections', 'site/pages/TranslateCreditsPage.tsx', 'src/services/CorrectionService.ts'],
  ])('line %s covers %s and not %s', (ticket, inside, outside) => {
    const configs = withOn(ticket);
    expect(covered(inside, configs)).toBe(true);
    expect(covered(outside, configs)).toBe(false);
  });

  // One real file per exempt glob, listed by hand so a dropped exemption fails here.
  it.each([
    'src/components/dev/DevWeatherBar.tsx',
    'src/components/design-system/CodeCardReference.tsx',
    'src/components/DevFixtureLoader.tsx',
    'src/components/UiLanguageDevRoute.tsx',
    'src/views/DesignSystemShowcase.tsx',
    'src/views/ModifierDisplayPrototype.tsx',
    'src/lib/dev/devAvatars.ts',
    'src/lib/devFixtures/longSave.ts',
    'src/lib/devRoutes.ts',
    'src/components/game/GamePrompts.ts',
    'src/components/game/ExperimentalPrompts.ts',
    'src/components/game/statusGlyphs/animate-ui/motion.tsx',
    'src/components/prompt/DevChipOptions.tsx',
    'src/lib/chipValues/sampleScene.ts',
    'src/lib/formaquestion/helpPrompt.ts',
    'src/lib/formaquestion/worldIndex.ts',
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
    'src/lib/coref/contributionReview.ts',
    'src/lib/hostedAi/devHostedSamples.ts',
    'src/lib/surface/surfaceLabels.ts',
    'src/lib/tools/toolCatalog.ts',
    'src/lib/tools/rollTool.ts',
    'src/lib/turnPipeline/turnPasses.ts',
    'src/lib/tools/toolTextMigration.ts',
    'src/lib/tools/sampleToolSnapshot.ts',
    'src/lib/tts/textCleanup.ts',
    'src/lib/tts/britishRules.ts',
    'src/lib/tts/homographs.ts',
    'src/lib/tts/textToPhonemes.ts',
    'src/lib/coref/mentionReading.ts',
    'src/lib/coref/wordTokenizer.ts',
    'src/lib/coref/bpe.ts',
    'src/lib/coref/probePassage.ts',
    'src/lib/turnPipeline/turnTestInputs.ts',
    'src/lib/turnPipeline/parityTestInputs.ts',
    'src/lib/turnPipeline/turnLandingFakePort.ts',
    'src/lib/turnPipeline/scriptLandingFakePort.ts',
    'src/lib/surface/surfaceReportChecks.ts',
    'src/lib/auditPresentation.ts',
    'src/lib/adminEvents.ts',
    'src/lib/helpTopics.ts',
    'src/lib/characterCandidates.ts',
    'src/lib/locationContext.ts',
    'src/lib/componentTypeDecisions.ts',
    'src/lib/accountAge.ts',
    'src/lib/bridgeDescription.ts',
  ])('exempts %s with every line on', (file) => {
    expect(existsSync(file), file).toBe(true);
    expect(covered(file, withOn(...LITERAL_GUARD_AREAS.map((area) => area.ticket)))).toBe(false);
  });

  // The shell is CommonJS, which a module-syntax sample does not parse as.
  const shellCode = `module.exports = { message: 'Your saves are here.' };\n`;
  const shellCovered = (file: string) => lint(shellCode, file, { configs: withOn(...LITERAL_GUARD_AREAS.map((area) => area.ticket)) }).includes(GUARD);

  it('covers the desktop shell', () => {
    expect(shellCovered('electron/main.cjs')).toBe(true);
    expect(shellCovered('electron/contextOverflow.cjs')).toBe(true);
  });

  it.each([
    'electron/shellLanguage.cjs',
    'electron/uiLanguage.cjs',
    'electron/generatedLanguage.cjs',
    'electron/formatLocaleRule.cjs',
    'electron/perfMeter.cjs',
  ])('exempts the shell file %s with every line on', (file) => {
    expect(existsSync(file), file).toBe(true);
    expect(shellCovered(file)).toBe(false);
  });

  it('exempts the shell test support with every line on', () => {
    expect(existsSync('electron/fakeLlamaServer.mjs')).toBe(true);
    expect(covered('electron/fakeLlamaServer.mjs', withOn(...LITERAL_GUARD_AREAS.map((area) => area.ticket)))).toBe(false);
  });
});

describe('the area list', () => {
  const posix = (file: string) => file.replaceAll('\\', '/');

  it('holds the pilot, on, one line per ticket 04 to 24, and the Translation Corrections line, on', () => {
    expect(LITERAL_GUARD_AREAS.map(({ ticket }) => ticket)).toEqual([
      'pilot', ...Array.from({ length: 21 }, (_, i) => String(i + 4).padStart(2, '0')), 'translation-corrections',
    ]);
    expect(LITERAL_GUARD_AREAS[0].on).toBe(true);
    expect(LITERAL_GUARD_AREAS.find(({ ticket }) => ticket === 'translation-corrections')?.on).toBe(true);
  });

  it('gives no file to two lines', () => {
    const owners = new Map<string, string[]>();
    for (const area of LITERAL_GUARD_AREAS) {
      for (const file of globSync(area.files, { exclude: area.ignores ?? [] }).map(posix).filter((name) => SOURCE.test(name))) {
        owners.set(file, [...(owners.get(file) ?? []), area.ticket]);
      }
    }
    expect([...owners].filter(([, tickets]) => tickets.length > 1)).toEqual([]);
  });

  it('names only globs that match at least one file', () => {
    for (const area of LITERAL_GUARD_AREAS) {
      for (const glob of [...area.files, ...(area.ignores ?? [])]) expect(globSync(glob), `${area.ticket} ${glob}`).not.toEqual([]);
    }
  });
});
