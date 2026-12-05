import type { ResourceKey } from 'i18next';
import errors from './locales/en/errors.json';
import game from './locales/en/game.json';
import shared from './locales/en/shared.json';
import { GENERATED_LANGUAGE, withGeneratedLanguage } from './generatedLanguage';
import { APP_START_NAMESPACES, catalogsByKey, type CatalogImport, ENGLISH, shippedLanguages, startI18n } from './instance';
import { applyUiLanguage, sendSavedUiLanguageToShell } from './uiLanguage';

const english: Record<string, ResourceKey> = { shared, game, errors };

// One lazy chunk per language and namespace; English for the start namespaces is in the main bundle above.
// Each glob skips the files of nonUiCatalogFiles.mjs; a glob takes literals only.
const lazy = import.meta.glob<ResourceKey>(['./locales/*/{shared,game,errors,play,editor,settings,help}.json', '!./locales/en/{shared,game,errors}.json'], { import: 'default' });
// Dev builds also load the hand-written test language, so the dev route can switch to it. Production drops the branch.
const testCatalogs: Record<string, CatalogImport> = import.meta.env.DEV
  ? import.meta.glob<ResourceKey>(['./testLocales/*/*.json', '!./testLocales/*/{status,terms}.json'], { import: 'default' })
  : {};

const catalogs = catalogsByKey(lazy, testCatalogs);

/** The languages this build ships a catalog for, English first. Dev builds add the generated test language. */
export const SHIPPED_UI_LANGUAGES = shippedLanguages(catalogs, import.meta.env.DEV ? [GENERATED_LANGUAGE] : []);

const load = (language: string, namespace: string) => catalogs.get(`${language}/${namespace}`)?.();

startI18n({
  english,
  namespaces: APP_START_NAMESPACES,
  load: import.meta.env.DEV ? withGeneratedLanguage(load, (namespace) => english[namespace] ?? load(ENGLISH, namespace)) : load,
});

void applyUiLanguage(SHIPPED_UI_LANGUAGES);
// The shell's copy can lag a choice saved before it listened, or be lost: resend it at each start.
sendSavedUiLanguageToShell();
