import i18next, { type i18n as I18n } from 'i18next';
import { describe, expect, it } from 'vitest';
import { buildCatalogIndex, lazyCatalogIndex } from './catalogIndex';

/** A started instance holding `resources`, with nothing loaded later unless a test adds it. */
function instance(resources: Record<string, Record<string, object>>): I18n {
  const created = i18next.createInstance();
  void created.init({ lng: 'en', fallbackLng: 'en', resources, initAsync: false, interpolation: { escapeValue: false } });
  return created;
}

const ids = (found: { namespace: string; key: string }[]) => found.map(({ namespace, key }) => `${namespace}:${key}`);

const game = {
  loadGame: {
    title: 'Load Game',
    deleteSave: 'Delete save',
    deleteSaveTitle: 'Delete save',
    deleteConfirm: 'Delete “{{name}}”? This can\'t be undone.',
    folderSaves_one: '{{count, number}} save',
    folderSaves_other: '{{count, number}} saves',
    named: '{{name}}',
    terms: '<0>Read</0> the agreement',
  },
};

describe('the catalog index', () => {
  it('finds a plain sentence, with spacing folded, and nothing for text no key holds', () => {
    const index = buildCatalogIndex(instance({ en: { game } }), 'en');

    expect(ids(index.lookup('  Load\n Game '))).toEqual(['game:loadGame.title']);
    expect(index.lookup('Harbor Night')).toEqual([]);
    expect(index.lookup('')).toEqual([]);
  });

  it('finds a sentence that holds a value, and a plural form under its base key', () => {
    const index = buildCatalogIndex(instance({ en: { game } }), 'en');

    expect(ids(index.lookup('Delete “Harbor Night”? This can\'t be undone.'))).toEqual(['game:loadGame.deleteConfirm']);
    expect(ids(index.lookup('1,000 saves'))).toEqual(['game:loadGame.folderSaves']);
    const [plural] = index.lookup('1 save');
    expect(plural.english).toEqual({ forms: { one: '{{count, number}} save', other: '{{count, number}} saves' } });
  });

  it('gives every key that reads the same', () => {
    const index = buildCatalogIndex(instance({ en: { game } }), 'en');

    expect(ids(index.lookup('Delete save'))).toEqual(['game:loadGame.deleteSave', 'game:loadGame.deleteSaveTitle']);
  });

  it('drops a sentence with a value when a key reads exactly as the text, and keeps it when none does', () => {
    const community = { changelog: { deleteNamed: 'Delete {{title}}' } };
    const index = buildCatalogIndex(instance({ en: { game, community } }), 'en');

    expect(ids(index.lookup('Delete save'))).toEqual(['game:loadGame.deleteSave', 'game:loadGame.deleteSaveTitle']);
    expect(ids(index.lookup('Delete Harbor Night'))).toEqual(['community:changelog.deleteNamed']);
  });

  it('never lets a sentence of values alone match every text, and reads a tagged sentence by its text', () => {
    const index = buildCatalogIndex(instance({ en: { game } }), 'en');

    expect(index.lookup('Anything at all')).toEqual([]);
    expect(ids(index.lookup('Read the agreement'))).toEqual(['game:loadGame.terms']);
  });

  it('skips the files that hold no UI text', () => {
    const index = buildCatalogIndex(instance({ en: { game, terms: { save: 'Load Game' } } }), 'en');

    expect(ids(index.lookup('Load Game'))).toEqual(['game:loadGame.title']);
  });

  it('matches the language on screen, with English for a key that language lacks', () => {
    const index = buildCatalogIndex(instance({ en: { game }, qaa: { game: { loadGame: { title: 'Lade Spiel' } } } }), 'qaa');

    expect(ids(index.lookup('Lade Spiel'))).toEqual(['game:loadGame.title']);
    expect(index.lookup('Load Game')).toEqual([]);
    const [fallback] = index.lookup('Delete “x”? This can\'t be undone.');
    expect(fallback.current).toEqual(fallback.english);
  });

  it('covers a namespace that loads after the first lookup', () => {
    const i18n = instance({ en: { game } });
    const lazy = lazyCatalogIndex(i18n);
    expect(lazy.get().lookup('Open the World Editor')).toEqual([]);

    i18n.addResourceBundle('en', 'editor', { open: { editor: 'Open the World Editor' } });

    expect(ids(lazy.get().lookup('Open the World Editor'))).toEqual(['editor:open.editor']);
    lazy.dispose();
  });

  it('builds once and reuses the index until a namespace arrives', () => {
    const i18n = instance({ en: { game } });
    const lazy = lazyCatalogIndex(i18n);
    const first = lazy.get();

    expect(lazy.get()).toBe(first);
    i18n.addResourceBundle('en', 'help', { a: 'Help text' });
    expect(lazy.get()).not.toBe(first);
    lazy.dispose();
  });
});
