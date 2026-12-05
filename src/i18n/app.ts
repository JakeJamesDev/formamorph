import type { ResourceKey } from 'i18next';
import errors from './locales/en/errors.json';
import game from './locales/en/game.json';
import shared from './locales/en/shared.json';
import { catalogsByKey, type CatalogImport, shippedLanguages, startI18n } from './instance';
import { applyUiLanguage, sendSavedUiLanguageToShell } from './uiLanguage';

// One lazy chunk per language and namespace; English is in the main bundle above.
// Each glob skips the files of nonUiCatalogFiles.mjs; a glob takes literals only.
const nonEnglish = import.meta.glob<ResourceKey>(['./locales/*/*.json', '!./locales/en/*.json', '!./locales/*/{status,terms}.json'], { import: 'default' });
// Dev builds also load the test-only language, so the dev route can switch to it. Production drops the branch.
const testCatalogs: Record<string, CatalogImport> = import.meta.env.DEV
  ? import.meta.glob<ResourceKey>(['./testLocales/*/*.json', '!./testLocales/*/{status,terms}.json'], { import: 'default' })
  : {};

const catalogs = catalogsByKey(nonEnglish, testCatalogs);

/** The languages this build ships a catalog for, English first. */
export const SHIPPED_UI_LANGUAGES = shippedLanguages(catalogs);

startI18n({
  english: { shared, game, errors },
  namespaces: ['shared', 'game', 'errors'],
  load: (language, namespace) => catalogs.get(`${language}/${namespace}`)?.(),
});

void applyUiLanguage(SHIPPED_UI_LANGUAGES);
// The shell's copy can lag a choice saved before it listened, or be lost: resend it at each start.
sendSavedUiLanguageToShell();
