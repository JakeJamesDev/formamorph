import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CATALOG_ROOTS,
  ENGLISH_FOLDER,
  catalogSnapshot,
  englishHash,
  languageStatus,
  languageSummary,
  languagesIn,
  markStrings,
  termsIn,
} from './catalogTools.mjs';
import { HAND_WRITTEN_TEST_LANGUAGE as TEST_LANGUAGE } from '../../src/test/testLanguage';

const FIXTURE = 'scripts/fixtures/catalog';
const [EN, DE, PL] = ['en', 'de', 'pl'].map((language) => join(FIXTURE, language));
const QAA = join(CATALOG_ROOTS[1], TEST_LANGUAGE);

type Json = Record<string, unknown>;

/** A temp copy of the fixture tree, or of the real English and test-language folders. */
const copyOf = (folders: Record<string, string>): Record<string, string> => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-'));
  return Object.fromEntries(
    Object.entries(folders).map(([language, folder]) => {
      cpSync(folder, join(root, language), { recursive: true });
      return [language, join(root, language)];
    }),
  );
};

const readJson = (file: string): Json => JSON.parse(readFileSync(file, 'utf8')) as Json;
const writeJson = (file: string, value: unknown) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

/** Sets one dotted path of a JSON file. */
const setIn = (file: string, path: string, value: unknown) => {
  const json = readJson(file);
  const parts = path.split('.');
  const parent = parts.slice(0, -1).reduce<Json>((node, part) => (node[part] ??= {}) as Json, json);
  parent[parts.at(-1) as string] = value;
  writeJson(file, json);
};

describe('string states', () => {
  it('keep the stored state while the stored hash equals the current English hash', () => {
    expect(languageStatus(EN, DE)).toEqual({
      game: { 'menu.title': 'reviewed', 'menu.back': 'draft', 'menu.saves': 'needs-review' },
      terms: { save: 'reviewed' },
    });
    expect(languageStatus(EN, PL)).toEqual({
      game: { 'menu.title': 'reviewed', 'menu.back': 'reviewed', 'menu.deleteSave': 'draft', 'menu.saves': 'reviewed' },
      terms: { save: 'reviewed', world: 'draft' },
    });
  });

  it('read needs-review in every language after an English sentence changes, with no status file edited', () => {
    const copy = copyOf({ en: EN, de: DE, pl: PL });
    const before = ['de', 'pl'].map((language) => readFileSync(join(copy[language], 'status.json'), 'utf8'));
    setIn(join(copy.en, 'game.json'), 'menu.title', 'Load a Game');
    expect(languageStatus(copy.en, copy.de).game['menu.title']).toBe('needs-review');
    expect(languageStatus(copy.en, copy.pl).game['menu.title']).toBe('needs-review');
    expect(['de', 'pl'].map((language) => readFileSync(join(copy[language], 'status.json'), 'utf8'))).toEqual(before);
  });

  it('read needs-review in the test language after an English sentence changes', () => {
    const copy = copyOf({ en: ENGLISH_FOLDER, [TEST_LANGUAGE]: QAA });
    expect(languageStatus(copy.en, copy[TEST_LANGUAGE]).game['loadGame.title']).toBe('draft');
    setIn(join(copy.en, 'game.json'), 'loadGame.title', 'Load a Game');
    expect(languageStatus(copy.en, copy[TEST_LANGUAGE]).game['loadGame.title']).toBe('needs-review');
    expect(languageStatus(copy.en, copy[TEST_LANGUAGE]).game['loadGame.back']).toBe('draft');
  });

  it('read draft for a translation with no status entry', () => {
    const copy = copyOf({ en: EN, de: DE });
    setIn(join(copy.de, 'game.json'), 'menu.deleteSave', 'Spielstand „{{name}}“ löschen');
    expect(languageStatus(copy.en, copy.de).game['menu.deleteSave']).toBe('draft');
  });

  it('fold the plural forms of one key into one string, in a language with more forms than English', () => {
    const states = languageStatus(EN, PL).game;
    expect(Object.keys(states).filter((key) => key.startsWith('menu.saves'))).toEqual(['menu.saves']);
  });

  it('fail on a status entry for a key the catalog does not hold, naming the key', () => {
    const copy = copyOf({ en: EN, de: DE });
    setIn(join(copy.de, 'status.json'), 'game', { ...(readJson(join(copy.de, 'status.json')).game as Json), 'menu.gone': { state: 'draft', hash: 'x' } });
    expect(() => languageStatus(copy.en, copy.de)).toThrow('game:menu.gone');
  });

  it('fail on a status entry for a string the language does not translate, naming the key', () => {
    const copy = copyOf({ en: EN, de: DE });
    setIn(join(copy.de, 'status.json'), 'game', { ...(readJson(join(copy.de, 'status.json')).game as Json), 'menu.deleteSave': { state: 'draft', hash: 'x' } });
    expect(() => languageStatus(copy.en, copy.de)).toThrow(/game:menu\.deleteSave, which the de catalog does not hold/);
  });

  it('fail on a translation of a key English does not hold, naming the key', () => {
    const copy = copyOf({ en: EN, pl: PL });
    setIn(join(copy.pl, 'game.json'), 'menu.extra', 'Dodatkowy');
    expect(() => languageStatus(copy.en, copy.pl)).toThrow(/pl catalog holds game:menu\.extra/);
  });

  it('fail on a stored needs-review state, naming the key', () => {
    const copy = copyOf({ en: EN, pl: PL });
    const status = readJson(join(copy.pl, 'status.json'));
    (status.game as Record<string, Json>)['menu.back'].state = 'needs-review';
    writeJson(join(copy.pl, 'status.json'), status);
    expect(() => languageStatus(copy.en, copy.pl)).toThrow(/game:menu\.back the state "needs-review"/);
  });
});

describe('the real catalogs', () => {
  it('agree with English and their status files in every language', () => {
    const languages = Object.assign({}, ...CATALOG_ROOTS.map(languagesIn)) as Record<string, string>;
    expect(Object.keys(languages)).toContain(TEST_LANGUAGE);
    for (const folder of Object.values(languages)) expect(() => languageStatus(ENGLISH_FOLDER, folder), folder).not.toThrow();
  });

  it('give English a term list and no status file', () => {
    expect(existsSync(join(ENGLISH_FOLDER, 'terms.json'))).toBe(true);
    expect(existsSync(join(ENGLISH_FOLDER, 'status.json'))).toBe(false);
  });
});

describe('the language summary', () => {
  it('gives the reviewed share of all English strings without the term list, and the draft flag', () => {
    expect(languageSummary(EN, DE)).toEqual({ draft: true, reviewedShare: 1 / 4 });
    expect(languageSummary(EN, PL)).toEqual({ draft: true, reviewedShare: 3 / 4 });
    expect(languageSummary(ENGLISH_FOLDER, QAA)).toEqual({ draft: true, reviewedShare: 0 });
  });

  it('reports a language as a draft while any string, a term included, is a draft', () => {
    const copy = copyOf({ en: EN, pl: PL });
    markStrings(copy.en, copy.pl, [{ namespace: 'game', key: 'menu.deleteSave' }], 'reviewed');
    expect(languageSummary(copy.en, copy.pl)).toEqual({ draft: true, reviewedShare: 1 });
    markStrings(copy.en, copy.pl, [{ namespace: 'terms', key: 'world' }], 'reviewed');
    expect(languageSummary(copy.en, copy.pl)).toEqual({ draft: false, reviewedShare: 1 });
  });
});

describe('marking strings', () => {
  it('records the state against the current English hash', () => {
    const copy = copyOf({ en: EN, de: DE });
    markStrings(copy.en, copy.de, [{ namespace: 'game', key: 'menu.saves' }], 'reviewed');
    expect(languageStatus(copy.en, copy.de).game['menu.saves']).toBe('reviewed');
    expect((readJson(join(copy.de, 'status.json')).game as Json)['menu.saves']).toEqual({
      state: 'reviewed',
      hash: englishHash({ forms: { one: '{{count}} save', other: '{{count}} saves' } }),
    });
  });

  it('refuses a key the catalog does not hold, a stored needs-review state and English', () => {
    const copy = copyOf({ en: EN, de: DE });
    expect(() => markStrings(copy.en, copy.de, [{ namespace: 'game', key: 'menu.deleteSave' }], 'draft')).toThrow('game:menu.deleteSave');
    expect(() => markStrings(copy.en, copy.de, [{ namespace: 'game', key: 'menu.back' }], 'needs-review')).toThrow('needs-review');
    expect(() => markStrings(copy.en, copy.en, [], 'draft')).toThrow('English');
  });
});

describe('the term list', () => {
  it('gives the entries whose English term is a whole word of the string, ignoring case', () => {
    expect(termsIn('Delete save “{{name}}”', EN, PL)).toEqual([{ key: 'save', english: 'save', translation: 'zapis' }]);
    expect(termsIn('SAVE the World', EN, DE)).toEqual([
      { key: 'save', english: 'save', translation: 'Spielstand' },
      { key: 'world', english: 'world', translation: null },
    ]);
  });

  it('gives none for a string without a term', () => {
    expect(termsIn('Back', EN, PL)).toEqual([]);
    expect(termsIn({ one: '{{count}} saved', other: '{{count}} saves' }, EN, PL)).toEqual([]);
  });
});

describe('the snapshot', () => {
  it('has the shape the spec fixes: text or forms, and a state for every language but English', () => {
    expect(catalogSnapshot('9.9.9', EN, { de: DE, pl: PL })).toEqual({
      release: '9.9.9',
      languages: {
        en: {
          game: {
            'menu.title': { text: 'Load Game' },
            'menu.back': { text: 'Back' },
            'menu.deleteSave': { text: 'Delete save “{{name}}”' },
            'menu.saves': { forms: { one: '{{count}} save', other: '{{count}} saves' } },
          },
          terms: { save: { text: 'save' }, world: { text: 'world' } },
        },
        de: {
          game: {
            'menu.title': { text: 'Spiel laden', state: 'reviewed' },
            'menu.back': { text: 'Zurück', state: 'draft' },
            'menu.saves': { forms: { one: '{{count}} Spielstand', other: '{{count}} Spielstände' }, state: 'needs-review' },
          },
          terms: { save: { text: 'Spielstand', state: 'reviewed' } },
        },
        pl: {
          game: {
            'menu.title': { text: 'Wczytaj grę', state: 'reviewed' },
            'menu.back': { text: 'Wstecz', state: 'reviewed' },
            'menu.deleteSave': { text: 'Usuń zapis „{{name}}”', state: 'draft' },
            'menu.saves': { forms: { one: '{{count}} zapis', few: '{{count}} zapisy', many: '{{count}} zapisów', other: '{{count}} zapisu' }, state: 'reviewed' },
          },
          terms: { save: { text: 'zapis', state: 'reviewed' }, world: { text: 'świat', state: 'draft' } },
        },
      },
    });
  });

  it('carries the test language with every string a draft', () => {
    const body = catalogSnapshot('9.9.9', ENGLISH_FOLDER, { [TEST_LANGUAGE]: QAA }) as { languages: Record<string, Record<string, Record<string, Json>>> };
    const states = Object.values(body.languages[TEST_LANGUAGE]).flatMap((entries) => Object.values(entries).map((entry) => entry.state));
    expect(states.length).toBeGreaterThan(40);
    expect(new Set(states)).toEqual(new Set(['draft']));
    expect(body.languages.en.game['loadGame.folderSaves']).toEqual({ forms: { one: '{{count, number}} save', other: '{{count, number}} saves' } });
  });
});
