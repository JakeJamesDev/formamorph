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
    ['a comparison', `export const a = (k: string) => k === 'Escape';\n`],
    ['the marked helper for fixed English', `import { fixedEnglish } from '@/lib/fixedEnglish';\nexport const PROMPT_LINE = fixedEnglish('The player opens the save list.');\n`],
    ['punctuation and numbers', `export const a = [' · ', '…', '100%', '—'];\n`],
    ['a disable with a reason', `// eslint-disable-next-line ${GUARD} -- a fixture name the player never reads\nexport const a = 'Fixture save';\n`],
  ])('passes %s', (_form, code) => {
    expect(lint(code, PILOT)).toEqual([]);
  });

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
    ['a default parameter', `export function row(title = 'Load Game') { return title; }\n`],
    ['a handler on a native element', `export const SaveRow = () => <button onClick={() => setMessage('Loading the save…')} />;\n`],
    ['a native element attribute', `export const SaveRow = () => <span aria-description="Your newest save" />;\n`],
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
  ])('passes %s', (_form, code) => {
    expect(lint(code, PILOT)).toEqual([]);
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
    ['a file on an off line', 'src/components/modals/MenuModal.tsx'],
    ['a file in no line', 'src/i18n/app.ts'],
    ['a test of a covered file', 'src/components/modals/LoadGameDialog.test.tsx'],
  ])('passes %s', (_name, file) => {
    expect(lint(code, file)).toEqual([]);
  });

  const withOn = (...tickets: string[]) => [
    ...(config as Linter.Config[]),
    ...(literalGuardConfig(LITERAL_GUARD_AREAS.map((area) => (tickets.includes(area.ticket) ? { ...area, on: true } : area))) as Linter.Config[]),
  ];
  const covered = (file: string, configs: Linter.Config[]) => lint(code, file, { configs }).includes(GUARD);

  it('covers the files of a line once that line is on', () => {
    const configs = withOn('09');
    expect(lint(code, 'src/views/GameViewer.tsx', { configs })).toEqual([REASON, GUARD]);
    expect(lint(code, 'src/views/WorldEditor.tsx', { configs })).toEqual([]);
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
    ['10', 'src/components/menu/StorageTab.tsx', 'src/components/menu/PublishModal.tsx'],
    ['19', 'src/lib/tools/a.ts', 'src/lib/testBench/a.ts'],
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
  ])('exempts %s with every line on', (file) => {
    expect(existsSync(file), file).toBe(true);
    expect(covered(file, withOn(...LITERAL_GUARD_AREAS.map((area) => area.ticket)))).toBe(false);
  });
});

describe('the area list', () => {
  const posix = (file: string) => file.replaceAll('\\', '/');

  it('holds the pilot, on, and one line per ticket 04 to 24', () => {
    expect(LITERAL_GUARD_AREAS.map(({ ticket }) => ticket)).toEqual(['pilot', ...Array.from({ length: 21 }, (_, i) => String(i + 4).padStart(2, '0'))]);
    expect(LITERAL_GUARD_AREAS[0].on).toBe(true);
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
