import { readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generatedCatalog } from '../../electron/generatedLanguage.cjs';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { APP_START_NAMESPACES, i18n, LAZY_NAMESPACES } from './instance';
import { catalogKeysRead, missingPluralForms, unformattedCounts, unreadKeys, unresolvedReads, type Catalog } from '@/test/catalogCheck';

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
