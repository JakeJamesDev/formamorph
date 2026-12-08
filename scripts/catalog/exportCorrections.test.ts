import { execFile, execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOG_ROOTS, ENGLISH_FOLDER, catalogSnapshot, exportCorrections, languageStatus, placeholderProblem, readStrings } from './catalogTools.mjs';
import { keySelections } from './keyTests.mjs';
import { HAND_WRITTEN_TEST_LANGUAGE as QAA_CODE } from '../../src/test/testLanguage';

const FIXTURE = 'scripts/fixtures/catalog';
const SERVER_FIXTURE = 'scripts/fixtures/catalog-server';
const QAA = join(CATALOG_ROOTS[1], QAA_CODE);
const CLI = resolve('scripts/catalog/cli.mjs');

type Json = Record<string, unknown>;
type Entry = { text: string } | { forms: Record<string, string> };
type Item = { id: number; language: string; namespace: string; key: string; accepted: Entry; author: { id: number; username: string } | null; english?: Entry };
type ReportEntry = { id: number; language: string; namespace: string; key: string; outcome: string; old?: Entry | null; new?: Entry; reason?: string; tests?: string[]; backTranslation?: string };

const AUTHOR = { id: 7, username: 'fixture-author' };
// The English each translation decision was made against, as the server sends it: the catalogs' English before any export.
const DECIDED_AGAINST: Record<string, Entry> = {
  'game:menu.title': { text: 'Load Game' },
  'game:menu.back': { text: 'Back' },
  'game:menu.deleteSave': { text: 'Delete save “{{name}}”' },
  'game:menu.saves': { forms: { one: '{{count}} save', other: '{{count}} saves' } },
  'terms:world': { text: 'world' },
  'server:mail.verifySubject': { text: 'Verify your email address' },
  'game:loadGame.title': { text: 'Load Game' },
};
const item = (id: number, language: string, namespace: string, key: string, accepted: Entry, author: Item['author'] = AUTHOR): Item => ({
  id,
  language,
  namespace,
  key,
  accepted,
  author,
  ...(language === 'en' ? {} : { english: DECIDED_AGAINST[`${namespace}:${key}`] }),
});

/** A temp copy of catalog folders: language → folder. */
const copyOf = (folders: Record<string, string>): Record<string, string> => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-export-'));
  return Object.fromEntries(
    Object.entries(folders).map(([language, folder]) => {
      cpSync(folder, join(root, language), { recursive: true });
      return [language, join(root, language)];
    }),
  );
};

const readJson = (file: string): Json => JSON.parse(readFileSync(file, 'utf8')) as Json;

/** Every file under a folder as relative path → bytes. */
const filesOf = (folder: string): Record<string, string> =>
  Object.fromEntries(
    (readdirSync(folder, { recursive: true, withFileTypes: true }) as { isFile(): boolean; name: string; parentPath: string }[])
      .filter((entry) => entry.isFile())
      .map((entry) => [relative(folder, join(entry.parentPath, entry.name)).replace(/\\/g, '/'), readFileSync(join(entry.parentPath, entry.name), 'utf8')]),
  );

const run = (copy: Record<string, string>, items: Item[], options: { skip?: (string | number)[]; testsFor?: (keys: { namespace: string; key: string }[]) => Record<string, string[]> } = {}) =>
  exportCorrections({ englishFolder: copy.en, folderOf: (language: string) => (language === 'en' ? null : (copy[language] ?? null)), items, ...options }) as { entries: ReportEntry[] };

/** Every string of every namespace but one key, for "touches no other key". */
const othersOf = (folder: string, namespace: string, key: string) => {
  const strings = readStrings(folder) as Record<string, Record<string, Entry>>;
  delete strings[namespace][key];
  return strings;
};

describe('the placeholder rule, pinned to the server cases (FormamorphServer tests/translationCorrections.test.js)', () => {
  const name = { text: 'Delete save “{{name}}”' };
  const hint = { text: 'Open the <guide>guide</guide> for help' };
  const saves = { forms: { one: '{{count}} save', other: '{{count}} saves' } };
  const cases: [string, Entry, unknown, string, unknown][] = [
    ['a plain text that drops a value', name, { text: '[Delete this save]' }, 'qaa', { code: 'CORRECTION_PLACEHOLDER_MISSING', params: { placeholder: '{{name}}' } }],
    ['a text that drops a tag', hint, { text: 'Open the guide</guide> for help' }, 'en', { code: 'CORRECTION_PLACEHOLDER_MISSING', params: { placeholder: '<guide>' } }],
    ['a text with every tag', hint, { text: 'Open the <guide>guide</guide>' }, 'qaa', null],
    ['plural forms without one the language needs', saves, { forms: { one: '{{count}} plik', other: '{{count}} pliku' } }, 'pl', { code: 'CORRECTION_FORM_MISSING', params: { form: 'few' } }],
    ['plural forms with one the language lacks', saves, { forms: { one: 'a {{count}}', two: 'b {{count}}', other: 'c {{count}}' } }, 'qaa', { code: 'CORRECTION_UNKNOWN_FORM', params: { form: 'two' } }],
    ['a plain text for a plural string', saves, { text: '{{count}} plików' }, 'pl', { code: 'CORRECTION_FORMS_REQUIRED', params: {} }],
    ['plural forms for a plain string', name, { forms: { one: 'x', other: 'y' } }, 'en', { code: 'CORRECTION_TEXT_REQUIRED', params: {} }],
    ['every form, the count dropped outside other', saves, { forms: { one: 'jeden plik', few: '{{count}} pliki', many: '{{count}} plików', other: '{{count}} pliku' } }, 'pl', null],
    ['an other form without the count', saves, { forms: { one: 'One save', other: 'Many saves' } }, 'en', { code: 'CORRECTION_FORM_PLACEHOLDER_MISSING', params: { placeholder: '{{count}}', form: 'other' } }],
    ['an other form with the count', saves, { forms: { one: 'One save', other: '{{count}} saved games' } }, 'en', null],
  ];
  it.each(cases)('%s', (_, english, entry, language, expected) => {
    expect(placeholderProblem(english, entry, language)).toEqual(expected);
  });
});

describe('the export', () => {
  it('changes one test-language string, marks it reviewed, and touches no other key', () => {
    const copy = copyOf({ en: ENGLISH_FOLDER, [QAA_CODE]: QAA });
    const others = othersOf(copy[QAA_CODE], 'game', 'loadGame.title');
    const statusBefore = readJson(join(copy[QAA_CODE], 'status.json'));
    const report = run(copy, [item(1, QAA_CODE, 'game', 'loadGame.title', { text: 'Ļöáð á Ĝáḿé' })]);
    expect(report.entries).toEqual([
      { id: 1, language: QAA_CODE, namespace: 'game', key: 'loadGame.title', outcome: 'changed', old: { text: 'Ļöáð Ĝáḿé' }, new: { text: 'Ļöáð á Ĝáḿé' }, backTranslation: '' },
    ]);
    expect(readStrings(copy[QAA_CODE]).game['loadGame.title']).toEqual({ text: 'Ļöáð á Ĝáḿé' });
    expect(languageStatus(copy.en, copy[QAA_CODE]).game['loadGame.title']).toBe('reviewed');
    expect(othersOf(copy[QAA_CODE], 'game', 'loadGame.title')).toEqual(others);
    const statusAfter = readJson(join(copy[QAA_CODE], 'status.json')) as Record<string, Json>;
    delete statusAfter.game['loadGame.title'];
    delete (statusBefore.game as Json)['loadGame.title'];
    expect(statusAfter).toEqual(statusBefore);
  });

  it('writes every form of a plural correction, in a language with more forms than English', () => {
    const copy = copyOf({ en: join(FIXTURE, 'en'), pl: join(FIXTURE, 'pl') });
    const forms = { one: '{{count}} zapis gry', few: '{{count}} zapisy gry', many: '{{count}} zapisów gry', other: '{{count}} zapisu gry' };
    run(copy, [item(2, 'pl', 'game', 'menu.saves', { forms })]);
    expect((readJson(join(copy.pl, 'game.json')).menu as Json)).toMatchObject({ saves_one: forms.one, saves_few: forms.few, saves_many: forms.many, saves_other: forms.other });
    expect(readStrings(copy.pl).game['menu.saves']).toEqual({ forms });
    expect(languageStatus(copy.en, copy.pl).game['menu.saves']).toBe('reviewed');
  });

  it('adds a string the language did not translate, in English order', () => {
    const copy = copyOf({ en: join(FIXTURE, 'en'), de: join(FIXTURE, 'de') });
    run(copy, [item(3, 'de', 'game', 'menu.deleteSave', { text: 'Spielstand „{{name}}“ löschen' })]);
    expect(Object.keys(readJson(join(copy.de, 'game.json')).menu as Json)).toEqual(['title', 'back', 'deleteSave', 'saves_one', 'saves_other']);
    expect(languageStatus(copy.en, copy.de).game['menu.deleteSave']).toBe('reviewed');
  });

  it('applies an English correction first: the test language reads needs-review, and its decision on the old English is not written', () => {
    const copy = copyOf({ en: ENGLISH_FOLDER, [QAA_CODE]: QAA });
    const qaaBefore = readFileSync(join(copy[QAA_CODE], 'game.json'), 'utf8');
    const report = run(copy, [
      item(4, QAA_CODE, 'game', 'loadGame.title', { text: 'Ļöáð á Ĝáḿé' }),
      item(5, 'en', 'game', 'loadGame.title', { text: 'Load a Game' }),
    ]);
    expect(readStrings(copy.en).game['loadGame.title']).toEqual({ text: 'Load a Game' });
    expect(languageStatus(copy.en, copy[QAA_CODE]).game['loadGame.title']).toBe('needs-review');
    expect(readFileSync(join(copy[QAA_CODE], 'game.json'), 'utf8')).toBe(qaaBefore);
    expect(report.entries.map(({ id, outcome, reason }) => ({ id, outcome, reason }))).toEqual([
      { id: 4, outcome: 'not-written', reason: 'English changed' },
      { id: 5, outcome: 'changed', reason: undefined },
    ]);
  });

  it('does not write a translation whose decision carries no English', () => {
    const copy = copyOf({ en: join(FIXTURE, 'en'), de: join(FIXTURE, 'de') });
    const before = filesOf(copy.de);
    const report = run(copy, [{ ...item(9, 'de', 'game', 'menu.back', { text: 'Zurück gehen' }), english: undefined }]);
    expect(report.entries).toEqual([{ id: 9, language: 'de', namespace: 'game', key: 'menu.back', outcome: 'not-written', reason: 'the server sent no English for the decision' }]);
    expect(filesOf(copy.de)).toEqual(before);
  });

  it('does not write a decision made against English that has changed since, by the English it carries', () => {
    const copy = copyOf({ en: join(FIXTURE, 'en'), pl: join(FIXTURE, 'pl') });
    const decided = { ...item(6, 'pl', 'game', 'menu.title', { text: 'Wczytaj grę teraz' }), english: { text: 'Load the Game' } };
    const current = { ...item(7, 'pl', 'game', 'menu.back', { text: 'Wróć' }), english: { text: 'Back' } };
    const plural = { ...item(8, 'pl', 'game', 'menu.saves', { forms: { one: '{{count}} plik', few: '{{count}} pliki', many: '{{count}} plików', other: '{{count}} pliku' } }), english: { forms: { other: '{{count}} saves', one: '{{count}} save' } } };
    const report = run(copy, [decided, current, plural]);
    expect(report.entries.map(({ id, outcome, reason }) => ({ id, outcome, reason }))).toEqual([
      { id: 6, outcome: 'not-written', reason: 'English changed' },
      { id: 7, outcome: 'changed', reason: undefined },
      { id: 8, outcome: 'changed', reason: undefined },
    ]);
    expect(readStrings(copy.pl).game['menu.title']).toEqual({ text: 'Wczytaj grę' });
  });

  it('reports one entry per change with old and new text, and one per skipped id', () => {
    const copy = copyOf({ en: join(FIXTURE, 'en'), de: join(FIXTURE, 'de'), pl: join(FIXTURE, 'pl') });
    const report = run(copy, [item(10, 'de', 'game', 'menu.back', { text: 'Zurück gehen' }), item(11, 'pl', 'game', 'menu.back', { text: 'Wróć' })], { skip: ['11'] });
    expect(report.entries).toEqual([
      { id: 10, language: 'de', namespace: 'game', key: 'menu.back', outcome: 'changed', old: { text: 'Zurück' }, new: { text: 'Zurück gehen' }, backTranslation: '' },
      { id: 11, language: 'pl', namespace: 'game', key: 'menu.back', outcome: 'skipped' },
    ]);
    expect(readStrings(copy.pl).game['menu.back']).toEqual({ text: 'Wstecz' });
  });

  it('does not write a correction for a removed key or one that drops an English placeholder, and names the reason', () => {
    const copy = copyOf({ en: join(FIXTURE, 'en'), de: join(FIXTURE, 'de') });
    const before = filesOf(copy.de);
    const report = run(copy, [
      item(12, 'de', 'game', 'menu.gone', { text: 'Weg' }),
      item(13, 'de', 'game', 'menu.deleteSave', { text: 'Spielstand löschen' }),
      item(14, 'en', 'game', 'menu.deleteSave', { text: 'Delete this save' }),
    ]);
    expect(report.entries.map(({ id, outcome, reason }) => ({ id, outcome, reason }))).toEqual([
      { id: 12, outcome: 'not-written', reason: 'the key is gone' },
      { id: 13, outcome: 'not-written', reason: 'the text drops {{name}} of the English' },
      { id: 14, outcome: 'not-written', reason: 'the text drops {{name}} of the English' },
    ]);
    expect(filesOf(copy.de)).toEqual(before);
    expect(readStrings(copy.en).game['menu.deleteSave']).toEqual({ text: 'Delete save “{{name}}”' });
  });

  it('names the tests of each changed English sentence through the key test selection', () => {
    const copy = copyOf({ en: join(FIXTURE, 'en') });
    const asked: unknown[] = [];
    const report = run(copy, [item(15, 'en', 'game', 'menu.title', { text: 'Load a Game' })], {
      testsFor: (keys) => {
        asked.push(keys);
        return { 'game:menu.title': ['src/a.test.tsx'] };
      },
    });
    expect(asked).toEqual([[{ namespace: 'game', key: 'menu.title' }]]);
    expect(report.entries[0]).toMatchObject({ outcome: 'changed', tests: ['src/a.test.tsx'] });
  });

  it('selects per key the sources that name it, without the always-run tests', () => {
    const sources = {
      'src/title.tsx': 'const title = t(($) => $.game.loadGame.title);',
      'src/back.tsx': 'const back = t(($) => $.game.loadGame.back);',
    };
    const selections = keySelections(
      [
        { namespace: 'game', key: 'loadGame.title' },
        { namespace: 'game', key: 'noSuchKey.anywhere' },
      ],
      sources,
      new Map(),
    ) as Record<string, string[]>;
    expect(selections).toEqual({ 'game:loadGame.title': ['src/title.tsx'], 'game:noSuchKey.anywhere': [] });
  });

  it('marks a "shown text is right" item reviewed with no text change', () => {
    const copy = copyOf({ en: join(FIXTURE, 'en'), de: join(FIXTURE, 'de') });
    const catalogBefore = readFileSync(join(copy.de, 'game.json'), 'utf8');
    expect(languageStatus(copy.en, copy.de).game['menu.back']).toBe('draft');
    const report = run(copy, [item(16, 'de', 'game', 'menu.back', { text: 'Zurück' }, null)]);
    expect(report.entries).toEqual([{ id: 16, language: 'de', namespace: 'game', key: 'menu.back', outcome: 'reviewed-no-change' }]);
    expect(readFileSync(join(copy.de, 'game.json'), 'utf8')).toBe(catalogBefore);
    expect(languageStatus(copy.en, copy.de).game['menu.back']).toBe('reviewed');
  });

  it('writes an accepted correction with no author whose text differs, as a deleted account leaves it', () => {
    const copy = copyOf({ en: join(FIXTURE, 'en'), de: join(FIXTURE, 'de') });
    const report = run(copy, [item(25, 'de', 'game', 'menu.back', { text: 'Zurück gehen' }, null)]);
    expect(report.entries[0]).toMatchObject({ outcome: 'changed', old: { text: 'Zurück' }, new: { text: 'Zurück gehen' } });
    expect(readStrings(copy.de).game['menu.back']).toEqual({ text: 'Zurück gehen' });
    expect(languageStatus(copy.en, copy.de).game['menu.back']).toBe('reviewed');
  });

  it('gives the snapshot the state reviewed for every exported string outside English', () => {
    const copy = copyOf({ en: join(FIXTURE, 'en'), de: join(FIXTURE, 'de'), pl: join(FIXTURE, 'pl') });
    run(copy, [
      item(17, 'de', 'game', 'menu.saves', { forms: { one: '{{count}} Speicherstand', other: '{{count}} Speicherstände' } }),
      item(18, 'de', 'game', 'menu.back', { text: 'Zurück' }, null),
      item(19, 'pl', 'game', 'menu.deleteSave', { text: 'Usuń zapis gry „{{name}}”' }),
      item(20, 'pl', 'terms', 'world', { text: 'świat' }),
    ]);
    const body = catalogSnapshot('9.9.9', copy.en, { de: copy.de, pl: copy.pl }) as { languages: Record<string, Record<string, Record<string, { state?: string }>>> };
    expect([body.languages.de.game['menu.saves'], body.languages.de.game['menu.back'], body.languages.pl.game['menu.deleteSave'], body.languages.pl.terms.world].map(({ state }) => state)).toEqual([
      'reviewed',
      'reviewed',
      'reviewed',
      'reviewed',
    ]);
  });

  it('changes nothing when it runs twice with the same input', () => {
    const copy = copyOf({ en: join(FIXTURE, 'en'), de: join(FIXTURE, 'de'), pl: join(FIXTURE, 'pl') });
    const items = [
      item(21, 'en', 'game', 'menu.back', { text: 'Go Back' }),
      item(22, 'pl', 'game', 'menu.title', { text: 'Wczytaj grę teraz' }),
      item(23, 'de', 'game', 'menu.deleteSave', { text: 'Spielstand „{{name}}“ löschen' }),
      item(24, 'de', 'game', 'menu.title', { text: 'Spiel laden' }, null),
      // A translation decided against the English that this export replaces stays unwritten on the second run too.
      item(26, 'en', 'game', 'menu.saves', { forms: { one: '{{count}} saved game', other: '{{count}} saved games' } }),
      item(27, 'de', 'game', 'menu.saves', { forms: { one: '{{count}} Speicherstand', other: '{{count}} Speicherstände' } }),
    ];
    const first = run(copy, items);
    expect(first.entries.map(({ outcome }) => outcome)).toEqual(['changed', 'changed', 'changed', 'reviewed-no-change', 'changed', 'not-written']);
    const once = Object.fromEntries(Object.entries(copy).map(([language, folder]) => [language, filesOf(folder)]));
    const second = run(copy, items);
    expect(Object.fromEntries(Object.entries(copy).map(([language, folder]) => [language, filesOf(folder)]))).toEqual(once);
    expect(second.entries.map(({ outcome }) => outcome)).toEqual(['reviewed-no-change', 'reviewed-no-change', 'reviewed-no-change', 'reviewed-no-change', 'reviewed-no-change', 'not-written']);
  });
});

describe('the wrappers against a stub of the server routes', () => {
  const TOKEN = 'stub-staff-token';
  // Shapes of the server's accepted list and snapshot response.
  const accepted = [
    { ...item(31, 'en', 'game', 'menu.back', { text: 'Go Back' }), decidedBy: AUTHOR, decidedAt: '2026-12-05T00:00:00.000Z', decisionId: 'd31' },
    { ...item(32, 'pl', 'game', 'menu.deleteSave', { text: 'Usuń zapis gry „{{name}}”' }), decidedBy: AUTHOR, decidedAt: '2026-12-05T00:00:00.000Z', decisionId: 'd32' },
    { ...item(33, 'pl', 'game', 'menu.title', { text: 'Wczytaj grę' }, null), decidedBy: AUTHOR, decidedAt: '2026-12-05T00:00:00.000Z', decisionId: 'd33' },
    { ...item(34, 'pl', 'terms', 'world', { text: 'Świat' }), decidedBy: AUTHOR, decidedAt: '2026-12-05T00:00:00.000Z', decisionId: 'd34' },
    { ...item(35, 'pl', 'server', 'mail.verifySubject', { text: 'Potwierdź adres e-mail' }), decidedBy: AUTHOR, decidedAt: '2026-12-05T00:00:00.000Z', decisionId: 'd35' },
  ];

  /** A repo folder holding the fixture catalogs where the CLI reads them, committed, beside a committed server repo. */
  const repo = () => {
    const parent = mkdtempSync(join(tmpdir(), 'catalog-wrapper-'));
    const server = join(parent, 'FormamorphServer');
    cpSync(SERVER_FIXTURE, join(server, 'locales'), { recursive: true });
    mkdirSync(join(server, 'hooks'));
    git(server, 'init', '-q');
    git(server, 'add', '--', 'locales');
    git(server, 'commit', '-q', '-m', 'fixture');
    const root = join(parent, 'formamorph');
    cpSync(join(FIXTURE, 'en'), join(root, 'src/i18n/locales/en'), { recursive: true });
    cpSync(join(FIXTURE, 'pl'), join(root, 'src/i18n/locales/pl'), { recursive: true });
    writeFileSync(join(root, 'package.json'), '{ "version": "9.9.9" }\n');
    writeFileSync(join(root, '.gitignore'), '.scratch/\n');
    mkdirSync(join(root, 'hooks'));
    git(root, 'init', '-q');
    commit(root);
    return root;
  };
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-c', `core.hooksPath=${join(cwd, 'hooks')}`, '-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', ...args], { cwd, stdio: 'ignore' });
  const commit = (cwd: string) => {
    git(cwd, 'add', '--', 'src', 'package.json', '.gitignore');
    git(cwd, 'commit', '-q', '-m', 'fixture');
  };

  const cli = (cwd: string, env: Record<string, string>, ...args: string[]) =>
    new Promise<{ code: number; out: string }>((done) => {
      const base = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('FORMAMORPH_'))) as Record<string, string>;
      execFile(process.execPath, [CLI, ...args], { cwd, env: { ...base, ...env } }, (error, stdout, stderr) => done({ code: error ? (typeof error.code === 'number' ? error.code : -1) : 0, out: `${stdout}${stderr}` }));
    });

  const stub = async () => {
    const seen: { method?: string; url?: string; auth?: string; body?: Json }[] = [];
    const server = createServer((request: IncomingMessage, response: ServerResponse) => {
      let raw = '';
      request.on('data', (chunk: Buffer) => (raw += chunk));
      request.on('end', () => {
        seen.push({ method: request.method, url: request.url, auth: request.headers.authorization, body: raw ? (JSON.parse(raw) as Json) : undefined });
        response.setHeader('Content-Type', 'application/json');
        if (request.headers.authorization !== `Bearer ${TOKEN}`) {
          response.statusCode = 401;
          response.end(JSON.stringify({ success: false, error: 'Not authorized' }));
        } else if (request.method === 'GET' && request.url === '/api/translations/corrections/accepted') {
          response.end(JSON.stringify({ count: accepted.length, data: accepted }));
        } else if (request.method === 'PUT' && request.url === '/api/translations/snapshot') {
          response.end(JSON.stringify({ data: { release: '9.9.9', languages: 2, strings: 6, closed: 0, olderEnglish: 3, shipped: 4, returned: 2 } }));
        } else {
          response.statusCode = 404;
          response.end('{}');
        }
      });
    });
    await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
    const env = { FORMAMORPH_API_BASE: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, FORMAMORPH_STAFF_TOKEN: TOKEN };
    return { env, seen, close: () => new Promise<void>((closed) => server.close(() => closed())) };
  };

  it('export and upload write the files the function writes, send the staff token, and print the shipped count', async () => {
    const server = await stub();
    try {
      const root = repo();
      const expected = copyOf({ en: join(FIXTURE, 'en'), pl: join(FIXTURE, 'pl'), serverEn: join(SERVER_FIXTURE, 'en'), serverPl: join(SERVER_FIXTURE, 'pl') });
      exportCorrections({ englishFolder: [expected.en, expected.serverEn], folderOf: (language: string) => (language === 'pl' ? [expected.pl, expected.serverPl] : null), items: accepted });
      const serverRepo = join(root, '..', 'FormamorphServer');

      const exported = await cli(root, server.env, 'export', '--report', '.scratch/report.json');
      expect(exported).toMatchObject({ code: 0 });
      expect(filesOf(join(root, 'src/i18n/locales/en'))).toEqual(filesOf(expected.en));
      expect(filesOf(join(root, 'src/i18n/locales/pl'))).toEqual(filesOf(expected.pl));
      expect(filesOf(join(serverRepo, 'locales/pl'))).toEqual(filesOf(expected.serverPl));
      expect(readStrings(join(serverRepo, 'locales/pl')).server['mail.verifySubject']).toEqual({ text: 'Potwierdź adres e-mail' });
      const report = readFileSync(join(root, '.scratch/report.json'), 'utf8');
      expect((JSON.parse(report) as { entries: ReportEntry[] }).entries.map(({ outcome }) => outcome)).toEqual(['changed', 'changed', 'reviewed-no-change', 'changed', 'changed']);

      const early = await cli(root, server.env, 'upload');
      expect(early.code).toBe(1);
      expect(early.out).toContain('Commit the catalog changes before the upload');

      commit(root);
      const serverDirty = await cli(root, server.env, 'upload');
      expect(serverDirty.code).toBe(1);
      expect(serverDirty.out).toContain('locales/pl/server.json');

      git(serverRepo, 'add', '--', 'locales');
      git(serverRepo, 'commit', '-q', '-m', 'export');
      const uploaded = await cli(root, server.env, 'upload');
      expect(uploaded).toMatchObject({ code: 0 });
      expect(uploaded.out).toContain('4 corrections shipped');
      expect(uploaded.out).toContain('2 returned to the reviewers');

      const put = server.seen.find(({ method }) => method === 'PUT');
      const pl = (put?.body?.languages as Record<string, Record<string, Record<string, { state: string }>>>).pl;
      expect([pl.game['menu.deleteSave'].state, pl.game['menu.title'].state, pl.terms.world.state, pl.server['mail.verifySubject'].state]).toEqual(['reviewed', 'reviewed', 'reviewed', 'reviewed']);
      expect(server.seen.map(({ auth }) => auth)).toEqual([`Bearer ${TOKEN}`, `Bearer ${TOKEN}`]);
      expect(`${exported.out}${uploaded.out}${report}`).not.toContain(TOKEN);
    } finally {
      await server.close();
    }
  });

  it('stops with the name of a missing variable, and with the status of a refused call', async () => {
    const server = await stub();
    try {
      const root = repo();
      const missing = await cli(root, { FORMAMORPH_API_BASE: server.env.FORMAMORPH_API_BASE }, 'export');
      expect(missing).toMatchObject({ code: 1 });
      expect(missing.out).toContain('FORMAMORPH_STAFF_TOKEN');
      const refused = await cli(root, { ...server.env, FORMAMORPH_STAFF_TOKEN: 'wrong' }, 'upload');
      expect(refused).toMatchObject({ code: 1 });
      expect(refused.out).toContain('refused with 401');
      expect(refused.out).not.toContain('wrong');
      const tracked = await cli(root, server.env, 'export', '--report', 'report.json');
      expect(tracked).toMatchObject({ code: 1 });
      expect(tracked.out).toContain('git does not ignore report.json');
    } finally {
      await server.close();
    }
  });
});
