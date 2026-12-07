import { readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generatedCatalog } from '../../electron/generatedLanguage.cjs';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { APP_START_NAMESPACES, i18n, LAZY_NAMESPACES } from './instance';
import { catalogKeysRead, missingPluralForms, tagMismatches, unformattedCounts, unreadKeys, unresolvedReads, type Catalog } from '@/test/catalogCheck';
import { NON_UI_CATALOG_FILES } from './nonUiCatalogFiles.mjs';

/** The client surfaces: the folders whose code reads each surface's namespaces. */
const SURFACES = [
  { name: 'the game app', roots: ['src'], namespaces: [...APP_START_NAMESPACES, ...LAZY_NAMESPACES] },
  { name: 'the account site', roots: ['site'], namespaces: ['shared', 'site', 'errors'] },
  { name: 'the Electron shell', roots: ['electron'], namespaces: ['shell'] },
] as const;

/** Every folder whose files may read a key; the landing template reads the site's header text. */
const KEY_SOURCE_ROOTS = ['src', 'site', 'electron', 'landing'];
const KEY_SOURCE = /\.(?:tsx?|jsx?|mjs|cjs|html)$/;
const NOT_A_SOURCE = /(?:^|\/)(?:node_modules|fixtures)\/|\.(?:test|spec)\.[^/]+$|\.d\.c?ts$/;

const sourcesUnder = (roots: readonly string[]): Record<string, string> => Object.fromEntries(
  roots.flatMap((root) => readdirSync(root, { recursive: true, encoding: 'utf8' })
    .map((file) => posix.join(root, file.replace(/\\/g, '/')))
    .filter((file) => KEY_SOURCE.test(file) && !NOT_A_SOURCE.test(file))
    .map((file) => [file, readFileSync(file, 'utf8')])),
);

const english = (namespace: string): Catalog => JSON.parse(readFileSync(join('src/i18n/locales/en', `${namespace}.json`), 'utf8')) as Catalog;

const everySource = sourcesUnder(KEY_SOURCE_ROOTS);

describe.each(SURFACES)('the catalog of $name', ({ roots, namespaces }) => {
  const reads = catalogKeysRead(sourcesUnder(roots));
  const generated = Object.fromEntries(namespaces.map((namespace) => [namespace, generatedCatalog(english(namespace))]));

  it('builds the test language from English, for every namespace', async () => {
    await i18n.changeLanguage(TEST_LANGUAGE);
    await i18n.loadNamespaces([...namespaces]);
    for (const namespace of namespaces) expect(i18n.getResourceBundle(TEST_LANGUAGE, namespace), namespace).toEqual(generated[namespace]);
  });

  it('resolves every key its code reads, in the test language built from English', () => {
    expect(unresolvedReads(reads, generated)).toEqual([]);
  });

  it('has every plural form of each plural key', () => {
    expect(namespaces.flatMap((namespace) => missingPluralForms(namespace, english(namespace)))).toEqual([]);
  });

  it('formats every count it shows in the region format', () => {
    expect(namespaces.flatMap((namespace) => unformattedCounts(namespace, english(namespace)))).toEqual([]);
  });

  it('holds no key that no code reads', () => {
    const all = catalogKeysRead(everySource);
    expect(namespaces.flatMap((namespace) => unreadKeys(namespace, english(namespace), all))).toEqual([]);
  });
});

/** Every translated namespace file: each language folder but English, shipped and test-only, with its namespace. */
const translatedFiles = ['src/i18n/locales', 'src/i18n/testLocales'].flatMap((root) => readdirSync(root)
  .filter((language) => language !== 'en')
  .flatMap((language) => readdirSync(join(root, language))
    .filter((file) => file.endsWith('.json') && !NON_UI_CATALOG_FILES.includes(file.replace(/\.json$/, '')))
    .map((file) => ({ language, namespace: file.replace(/\.json$/, ''), path: posix.join(root, language, file) }))));

describe('the named tags of each language', () => {
  it('finds a translated catalog to compare', () => {
    expect(translatedFiles.length).toBeGreaterThan(0);
  });

  it.each(translatedFiles)('$language/$namespace holds the same tags as English in every key', ({ namespace, path }) => {
    const translated = JSON.parse(readFileSync(path, 'utf8')) as Catalog;
    expect(tagMismatches(namespace, english(namespace), translated)).toEqual([]);
  });

  it('keeps every tag in the test language built from English', () => {
    const namespaces = [...new Set(SURFACES.flatMap((surface) => surface.namespaces))];
    expect(namespaces.flatMap((namespace) => tagMismatches(namespace, english(namespace), generatedCatalog(english(namespace)) as Catalog))).toEqual([]);
  });

  const source: Catalog = { gate: { lock: '<subject>{{name}}</subject> needs <value>{{n}}</value>', note: 'Go <strong>now</strong>.<br/>Then rest.' } };
  it.each([
    ['drops a tag', { gate: { lock: '{{name}} needs <value>{{n}}</value>' } }],
    ['misspells a tag', { gate: { lock: '<subjet>{{name}}</subjet> needs <value>{{n}}</value>' } }],
    ['drops a closing tag', { gate: { lock: '<subject>{{name}} needs <value>{{n}}</value>' } }],
    ['drops a self-closing tag', { gate: { note: 'Go <strong>now</strong>. Then rest.' } }],
  ])('fails a language that %s', (_case, translated) => {
    expect(tagMismatches('game', source, translated as Catalog)).toEqual([`game.gate.${Object.keys(translated.gate)[0]}`]);
  });

  it('passes a language that reorders the tags and adds a plural form', () => {
    const base: Catalog = { gate: { lock: '<subject>{{name}}</subject> needs <value>{{n}}</value>', rows_other: '<b>{{count}}</b> rows' } };
    const translated: Catalog = { gate: { lock: '<value>{{n}}</value> braucht <subject>{{name}}</subject>', rows_few: '<b>{{count}}</b> wierszy' } };
    expect(tagMismatches('game', base, translated)).toEqual([]);
  });
});
