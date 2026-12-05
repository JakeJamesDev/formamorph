import type { ResourceKey } from 'i18next';
import errors from './locales/en/errors.json';
import shared from './locales/en/shared.json';
import site from './locales/en/site.json';
import { GENERATED_LANGUAGE, withGeneratedLanguage } from './generatedLanguage';
import { catalogsByKey, type CatalogImport, shippedLanguages, startI18n } from './instance';

export { ENGLISH } from './instance';

// The account site's namespaces only: the game catalog stays out of its bundle. English is in the main bundle above.
const nonEnglish = import.meta.glob<ResourceKey>(['./locales/*/{shared,site,errors}.json', '!./locales/en/*.json'], { import: 'default' });
// Dev builds also load the hand-written test language and build the generated one. Production drops the branch.
const testCatalogs: Record<string, CatalogImport> = import.meta.env.DEV
  ? import.meta.glob<ResourceKey>('./testLocales/*/{shared,site,errors}.json', { import: 'default' })
  : {};

const catalogs = catalogsByKey(nonEnglish, testCatalogs);

/** The languages the site ships a catalog for, English first. */
export const SITE_UI_LANGUAGES = shippedLanguages(catalogs, import.meta.env.DEV ? [GENERATED_LANGUAGE] : []);

const english: Record<string, ResourceKey> = { shared, site, errors };
const load = (language: string, namespace: string) => catalogs.get(`${language}/${namespace}`)?.();

startI18n({
  english,
  namespaces: ['shared', 'site', 'errors'],
  load: import.meta.env.DEV ? withGeneratedLanguage(load, (namespace) => english[namespace]) : load,
});
