import type { ResourceKey } from 'i18next';
import errors from './locales/en/errors.json';
import shared from './locales/en/shared.json';
import site from './locales/en/site.json';
import { catalogsByKey, type CatalogImport, shippedLanguages, startI18n } from './instance';
import { applyUiLanguage } from './uiLanguage';

// The account site's namespaces only: the game catalog stays out of its bundle. English is in the main bundle above.
const nonEnglish = import.meta.glob<ResourceKey>(['./locales/*/{shared,site,errors}.json', '!./locales/en/*.json'], { import: 'default' });
// Dev builds also load the test-only language. Production drops the branch.
const testCatalogs: Record<string, CatalogImport> = import.meta.env.DEV
  ? import.meta.glob<ResourceKey>('./testLocales/*/{shared,site,errors}.json', { import: 'default' })
  : {};

const catalogs = catalogsByKey(nonEnglish, testCatalogs);

/** The languages the site ships a catalog for, English first. */
export const SITE_UI_LANGUAGES = shippedLanguages(catalogs);

startI18n({
  english: { shared, site, errors },
  namespaces: ['shared', 'site', 'errors'],
  load: (language, namespace) => catalogs.get(`${language}/${namespace}`)?.(),
});

void applyUiLanguage(SITE_UI_LANGUAGES);
