/**
 * The catalog start of the Test Bench worker. A worker has its own copy of every module, so the page's
 * instance is not there: this starts the worker's own with the namespaces its code reads, English in memory.
 */
import type { ResourceKey } from 'i18next';
import editor from './locales/en/editor.json';
import game from './locales/en/game.json';
import shared from './locales/en/shared.json';
import { withGeneratedLanguage } from './generatedLanguage';
import { catalogsByKey, type CatalogImport, i18n, startI18n } from './instance';

const english: Record<string, ResourceKey> = { shared, game, editor };

// The worker's namespaces only; English is in the worker bundle above.
const nonEnglish = import.meta.glob<ResourceKey>(['./locales/*/{shared,game,editor}.json', '!./locales/en/*.json'], { import: 'default' });
// Dev builds also load the hand-written test language and build the generated one. Production drops the branch.
const testCatalogs: Record<string, CatalogImport> = import.meta.env.DEV
  ? import.meta.glob<ResourceKey>('./testLocales/*/{shared,game,editor}.json', { import: 'default' })
  : {};

const catalogs = catalogsByKey(nonEnglish, testCatalogs);
const load = (language: string, namespace: string) => catalogs.get(`${language}/${namespace}`)?.();

startI18n({
  english,
  namespaces: ['shared', 'game', 'editor'],
  load: import.meta.env.DEV ? withGeneratedLanguage(load, (namespace) => english[namespace]) : load,
});

/**
 * Switches the worker to the page's UI Language and waits until its namespaces are in. A namespace that
 * fails to load reads English, so a reply never holds a raw key.
 */
export async function pinUiLanguage(language: string | undefined): Promise<void> {
  if (!language || language === i18n.language) return;
  await i18n.changeLanguage(language).catch(() => {});
}
