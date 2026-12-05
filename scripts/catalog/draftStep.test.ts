import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CATALOG_ROOTS,
  ENGLISH_FOLDER,
  exportCorrections,
  fillBackTranslations,
  languageStatus,
  missingStrings,
  pluralFormsOf,
  readStrings,
  writeDrafts,
} from './catalogTools.mjs';
import { HAND_WRITTEN_TEST_LANGUAGE as QAA_CODE } from '../../src/test/testLanguage';

const FIXTURE = 'scripts/fixtures/catalog';
const [EN, DE, PL] = ['en', 'de', 'pl'].map((language) => join(FIXTURE, language));
const QAA = join(CATALOG_ROOTS[1], QAA_CODE);

type Json = Record<string, unknown>;
type Entry = { text: string } | { forms: Record<string, string> };
type Draft = { namespace: string; key: string } & ({ text: string } | { forms: Record<string, string> });
type Missing = { namespace: string; key: string; english: string | Record<string, string>; forms?: string[]; present?: Record<string, string>; terms: { key: string; translation: unknown }[] };

const readJson = (file: string): Json => JSON.parse(readFileSync(file, 'utf8')) as Json;
const writeJson = (file: string, value: unknown) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

/** A temp copy of catalog folders: language → folder. */
const copyOf = (folders: Record<string, string>): Record<string, string> => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-draft-'));
  return Object.fromEntries(
    Object.entries(folders).map(([language, folder]) => {
      cpSync(folder, join(root, language), { recursive: true });
      return [language, join(root, language)];
    }),
  );
};

/** Removes leaves of a nested catalog file by name, and their status entries. */
const removeLeaves = (folder: string, namespace: string, parent: string, names: string[], statusKeys: string[]) => {
  const file = join(folder, `${namespace}.json`);
  const catalog = readJson(file);
  const node = parent.split('.').reduce<Json>((at, part) => at[part] as Json, catalog);
  for (const name of names) delete node[name];
  writeJson(file, catalog);
  const status = readJson(join(folder, 'status.json')) as Record<string, Json>;
  for (const key of statusKeys) delete status[namespace][key];
  writeJson(join(folder, 'status.json'), status);
};

const missing = (english: string, folder: string, language: string) => missingStrings(english, folder, language) as Missing[];
const write = (english: string, folder: string, language: string, drafts: Draft[]) =>
  writeDrafts({ englishFolder: english, folder, language, drafts }) as { written: { namespace: string; key: string }[]; failed: { namespace: string; key: string; reason: string }[] };
const names = (list: { namespace: string; key: string }[]) => list.map(({ namespace, key }) => `${namespace}:${key}`);

describe('the missing list', () => {
  it('names exactly the keys a fixture language has no translation for, term list first, with plural forms and terms', () => {
    const copy = copyOf({ en: EN, de: DE });
    removeLeaves(copy.de, 'game', 'menu', ['saves_one', 'saves_other'], ['menu.saves']);
    const list = missing(copy.en, copy.de, 'de');
    expect(names(list)).toEqual(['terms:world', 'game:menu.deleteSave', 'game:menu.saves']);
    expect(list[1]).toEqual({ namespace: 'game', key: 'menu.deleteSave', english: 'Delete save “{{name}}”', terms: [{ key: 'save', english: 'save', translation: 'Spielstand' }] });
    expect(list[2]).toMatchObject({ english: { one: '{{count}} save', other: '{{count}} saves' }, forms: ['one', 'other'] });
    expect(list[2]).not.toHaveProperty('present');
  });

  it('lists only the absent forms of a plural string in a language with more forms than English', () => {
    const copy = copyOf({ en: EN, pl: PL });
    removeLeaves(copy.pl, 'game', 'menu', ['saves_few', 'saves_many'], []);
    const list = missing(copy.en, copy.pl, 'pl');
    expect(names(list)).toEqual(['game:menu.saves']);
    expect(list[0]).toMatchObject({ forms: ['few', 'many'], present: { one: '{{count}} zapis', other: '{{count}} zapisu' } });
  });

  it('never lists a string with text, whatever its state', () => {
    // The de fixture holds a draft, a reviewed and a needs-review string.
    expect(languageStatus(EN, DE).game).toEqual({ 'menu.title': 'reviewed', 'menu.back': 'draft', 'menu.saves': 'needs-review' });
    expect(names(missing(EN, DE, 'de'))).toEqual(['terms:world', 'game:menu.deleteSave']);
  });
});

describe('a draft write', () => {
  it('stores the text and marks the string draft, beside the strings it leaves alone', () => {
    const copy = copyOf({ en: EN, de: DE });
    const before = readStrings(copy.de) as Record<string, Record<string, Entry>>;
    const result = write(copy.en, copy.de, 'de', [
      { namespace: 'game', key: 'menu.deleteSave', text: 'Spielstand „{{name}}“ löschen' },
      { namespace: 'terms', key: 'world', text: 'Welt' },
    ]);
    expect(result).toEqual({ written: [{ namespace: 'game', key: 'menu.deleteSave' }, { namespace: 'terms', key: 'world' }], failed: [] });
    const after = readStrings(copy.de) as Record<string, Record<string, Entry>>;
    expect(after.game['menu.deleteSave']).toEqual({ text: 'Spielstand „{{name}}“ löschen' });
    expect(after.terms.world).toEqual({ text: 'Welt' });
    expect({ ...after.game, 'menu.deleteSave': undefined }).toEqual({ ...before.game, 'menu.deleteSave': undefined });
    expect(languageStatus(copy.en, copy.de)).toEqual({
      game: { 'menu.title': 'reviewed', 'menu.back': 'draft', 'menu.deleteSave': 'draft', 'menu.saves': 'needs-review' },
      terms: { save: 'reviewed', world: 'draft' },
    });
    expect(Object.keys(readJson(join(copy.de, 'game.json')).menu as Json)).toEqual(['title', 'back', 'deleteSave', 'saves_one', 'saves_other']);
    expect(missing(copy.en, copy.de, 'de')).toEqual([]);
  });

  it('adds the absent forms of a plural string and keeps the present ones', () => {
    const copy = copyOf({ en: EN, pl: PL });
    removeLeaves(copy.pl, 'game', 'menu', ['saves_few', 'saves_many'], []);
    const result = write(copy.en, copy.pl, 'pl', [
      { namespace: 'game', key: 'menu.saves', forms: { one: 'ZMIENIONE {{count}}', few: '{{count}} zapisy', many: '{{count}} zapisów' } },
    ]);
    expect(result.failed).toEqual([]);
    expect((readStrings(copy.pl) as Record<string, Record<string, Entry>>).game['menu.saves']).toEqual({
      forms: { one: '{{count}} zapis', few: '{{count}} zapisy', many: '{{count}} zapisów', other: '{{count}} zapisu' },
    });
    expect(languageStatus(copy.en, copy.pl).game['menu.saves']).toBe('draft');
  });

  it('does not write a draft that drops a placeholder or lacks a needed plural form, and reports each', () => {
    const copy = copyOf({ en: EN, pl: PL });
    removeLeaves(copy.pl, 'game', 'menu', ['deleteSave', 'saves_one', 'saves_few', 'saves_many', 'saves_other'], ['menu.deleteSave', 'menu.saves']);
    const before = readFileSync(join(copy.pl, 'game.json'), 'utf8');
    const statusBefore = readFileSync(join(copy.pl, 'status.json'), 'utf8');
    const result = write(copy.en, copy.pl, 'pl', [
      { namespace: 'game', key: 'menu.deleteSave', text: 'Usuń zapis' },
      { namespace: 'game', key: 'menu.saves', forms: { one: '{{count}} zapis', other: '{{count}} zapisu' } },
    ]);
    expect(result).toEqual({
      written: [],
      failed: [
        { namespace: 'game', key: 'menu.deleteSave', reason: 'the text drops {{name}} of the English' },
        { namespace: 'game', key: 'menu.saves', reason: 'the "few" form is missing' },
      ],
    });
    expect(readFileSync(join(copy.pl, 'game.json'), 'utf8')).toBe(before);
    expect(readFileSync(join(copy.pl, 'status.json'), 'utf8')).toBe(statusBefore);
  });

  it('never overwrites a string that has a translation, whatever its state, and reports it', () => {
    const copy = copyOf({ en: EN, de: DE });
    const files = ['game.json', 'status.json'].map((name) => readFileSync(join(copy.de, name), 'utf8'));
    const result = write(copy.en, copy.de, 'de', [
      { namespace: 'game', key: 'menu.title', text: 'Überschrieben' },
      { namespace: 'game', key: 'menu.saves', forms: { one: '{{count}} X', other: '{{count}} Xe' } },
      { namespace: 'game', key: 'menu.gone', text: 'Weg' },
    ]);
    expect(result.written).toEqual([]);
    expect(result.failed.map(({ key, reason }) => `${key}: ${reason}`)).toEqual([
      'menu.title: the string already has a translation',
      'menu.saves: the string already has a translation',
      'menu.gone: English holds no such string',
    ]);
    expect(['game.json', 'status.json'].map((name) => readFileSync(join(copy.de, name), 'utf8'))).toEqual(files);
  });

  it('drafts a newly opened language, a folder with an empty term list and status file, into new catalog files', () => {
    const copy = copyOf({ en: EN });
    const folder = join(copy.en, '..', 'de');
    mkdirSync(folder);
    writeJson(join(folder, 'terms.json'), {});
    writeJson(join(folder, 'status.json'), {});
    const list = missing(copy.en, folder, 'de');
    expect(names(list)).toEqual(['terms:save', 'terms:world', 'game:menu.title', 'game:menu.back', 'game:menu.deleteSave', 'game:menu.saves']);
    const result = write(copy.en, folder, 'de', [
      { namespace: 'terms', key: 'save', text: 'Spielstand' },
      { namespace: 'terms', key: 'world', text: 'Welt' },
      { namespace: 'game', key: 'menu.title', text: 'Spiel laden' },
      { namespace: 'game', key: 'menu.back', text: 'Zurück' },
      { namespace: 'game', key: 'menu.deleteSave', text: 'Spielstand „{{name}}“ löschen' },
      { namespace: 'game', key: 'menu.saves', forms: { other: '{{count}} Spielstände', one: '{{count}} Spielstand' } },
    ]);
    expect(result.failed).toEqual([]);
    expect(readJson(join(folder, 'game.json'))).toEqual({
      menu: { title: 'Spiel laden', back: 'Zurück', deleteSave: 'Spielstand „{{name}}“ löschen', saves_one: '{{count}} Spielstand', saves_other: '{{count}} Spielstände' },
    });
    expect(Object.keys(readJson(join(folder, 'game.json')).menu as Json)).toEqual(['title', 'back', 'deleteSave', 'saves_one', 'saves_other']);
    expect(missing(copy.en, folder, 'de')).toEqual([]);
    expect(Object.values(languageStatus(copy.en, folder)).flatMap((states) => Object.values(states))).toEqual(Array(6).fill('draft'));
  });

  it('refuses English and a draft that is not an object', () => {
    expect(() => write(EN, EN, 'en', [])).toThrow('English takes no drafts.');
    const copy = copyOf({ en: EN, de: DE });
    expect(write(copy.en, copy.de, 'de', [null as unknown as Draft]).failed).toEqual([{ namespace: undefined, key: undefined, reason: 'English holds no such string' }]);
  });

  it('writes the first of two drafts for one string and refuses the second', () => {
    const copy = copyOf({ en: EN, de: DE });
    const result = write(copy.en, copy.de, 'de', [
      { namespace: 'game', key: 'menu.deleteSave', text: 'Spielstand „{{name}}“ löschen' },
      { namespace: 'game', key: 'menu.deleteSave', text: 'Zweiter „{{name}}“' },
    ]);
    expect(names(result.written)).toEqual(['game:menu.deleteSave']);
    expect(result.failed).toEqual([{ namespace: 'game', key: 'menu.deleteSave', reason: 'the string already has a translation' }]);
    expect((readStrings(copy.de) as Record<string, Record<string, Entry>>).game['menu.deleteSave']).toEqual({ text: 'Spielstand „{{name}}“ löschen' });
  });
});

describe('the draft step on a fixture copy of the test language', () => {
  /** The real test language, with English cut to the keys it translates, so the count never depends on the text move. */
  const testLanguageCopy = () => {
    const copy = copyOf({ [QAA_CODE]: QAA });
    copy.en = join(copy[QAA_CODE], '..', 'en');
    mkdirSync(copy.en);
    const english = readStrings(ENGLISH_FOLDER) as Record<string, Record<string, Entry>>;
    for (const [namespace, entries] of Object.entries(readStrings(QAA) as Record<string, Record<string, Entry>>)) {
      const flat: Record<string, string> = {};
      for (const key of Object.keys(entries)) {
        const entry = english[namespace][key];
        if ('forms' in entry) for (const [form, text] of Object.entries(entry.forms)) flat[`${key}_${form}`] = text;
        else flat[key] = entry.text;
      }
      writeJson(join(copy.en, `${namespace}.json`), flat);
    }
    return copy;
  };
  const accent = (text: string) => text.replace(/[aeo](?![^{]*\}\})/g, (letter) => ({ a: 'á', e: 'é', o: 'ö' })[letter] as string);

  it('drafts the removed strings, marks them draft, and leaves the missing list empty', () => {
    const copy = testLanguageCopy();
    const folder = copy[QAA_CODE];
    expect(missing(copy.en, folder, QAA_CODE)).toEqual([]);
    removeLeaves(folder, 'game', 'loadGame', ['title', 'savesFolder', 'folderSaves_one', 'folderSaves_other'], ['loadGame.title', 'loadGame.savesFolder', 'loadGame.folderSaves']);
    const list = missing(copy.en, folder, QAA_CODE);
    expect(names(list)).toEqual(['game:loadGame.title', 'game:loadGame.savesFolder', 'game:loadGame.folderSaves']);

    const drafts = list.map((entry): Draft =>
      typeof entry.english === 'string'
        ? { namespace: entry.namespace, key: entry.key, text: accent(entry.english) }
        : { namespace: entry.namespace, key: entry.key, forms: Object.fromEntries(pluralFormsOf(QAA_CODE).map((form: string) => [form, accent((entry.english as Record<string, string>).other)])) },
    );
    expect(write(copy.en, folder, QAA_CODE, drafts).failed).toEqual([]);
    expect(missing(copy.en, folder, QAA_CODE)).toEqual([]);
    const states = languageStatus(copy.en, folder).game;
    expect([states['loadGame.title'], states['loadGame.savesFolder'], states['loadGame.folderSaves']]).toEqual(['draft', 'draft', 'draft']);
  });
});

describe('the draft command', () => {
  it('refuses a language that is not open unless --folder names a copy, and leaves the test language alone', () => {
    const copy = copyOf({ en: EN, de: DE });
    const from = join(copy.de, '..', 'drafts.json');
    writeJson(from, [{ namespace: 'game', key: 'loadGame.title', text: 'X' }]);
    const before = readFileSync(join(QAA, 'game.json'), 'utf8');
    const run = (args: string[]) => spawnSync(process.execPath, ['scripts/catalog/cli.mjs', ...args], { encoding: 'utf8' });
    const refused = run(['draft', QAA_CODE, '--from', from]);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain(`"${QAA_CODE}" is no open language. Pass --folder to work on a copy.`);
    expect(readFileSync(join(QAA, 'game.json'), 'utf8')).toBe(before);
    expect(run(['missing', '--folder', copy.de]).stderr).toContain('Name the language before --english or --folder.');
    const listed = run(['missing', 'de', '--english', copy.en, '--folder', copy.de]);
    expect(names(JSON.parse(listed.stdout) as Missing[])).toEqual(['terms:world', 'game:menu.deleteSave']);
  });
});

describe('back-translations in the change report', () => {
  const exported = () => {
    const copy = copyOf({ en: EN, de: DE, pl: PL });
    const report = exportCorrections({
      englishFolder: copy.en,
      folderOf: (language: string) => copy[language] ?? null,
      items: [
        { id: 1, language: 'en', namespace: 'game', key: 'menu.back', accepted: { text: 'Go Back' }, author: null },
        { id: 2, language: 'de', namespace: 'game', key: 'menu.title', accepted: { text: 'Spiel öffnen' }, author: null, english: { text: 'Load Game' } },
        { id: 3, language: 'pl', namespace: 'game', key: 'menu.title', accepted: { text: 'Wczytaj grę' }, author: null, english: { text: 'Load Game' } },
        { id: 4, language: 'pl', namespace: 'terms', key: 'world', accepted: { text: 'Świat' }, author: null, english: { text: 'world' } },
      ],
    }) as { entries: { id: number; outcome: string; backTranslation?: string }[] };
    return report;
  };

  it('fills every change outside English and reports none missing', () => {
    const report = exported();
    expect(report.entries.map(({ id, outcome }) => `${id} ${outcome}`)).toEqual(['1 changed', '2 changed', '3 reviewed-no-change', '4 changed']);
    expect(fillBackTranslations(report, { 2: 'Open game', 4: 'World' })).toEqual({ missing: [] });
    expect(report.entries.filter(({ outcome }) => outcome === 'changed').map(({ id, backTranslation }) => [id, backTranslation])).toEqual([
      [1, ''],
      [2, 'Open game'],
      [4, 'World'],
    ]);
  });

  it('names the changes still lacking one, and refuses an id that takes none', () => {
    const report = exported();
    expect(fillBackTranslations(report, { 2: 'Open game' })).toEqual({ missing: [4] });
    expect(() => fillBackTranslations(report, { 1: 'Go back' })).toThrow('No change outside English has the id 1.');
    expect(() => fillBackTranslations(report, { 3: 'Load game' })).toThrow('No change outside English has the id 3.');
    expect(() => fillBackTranslations(report, { 4: ' ' })).toThrow('The back-translation of 4 is empty.');
  });
});
