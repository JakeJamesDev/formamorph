import type { ResourceKey } from 'i18next';
import errors from './locales/en/errors.json';
import game from './locales/en/game.json';
import shared from './locales/en/shared.json';
import { ENGLISH, startI18n } from './instance';
import { applyUiLanguage, sendSavedUiLanguageToShell } from './uiLanguage';

type Loader = () => Promise<ResourceKey>;

// One lazy chunk per language and namespace; English is in the main bundle above.
const others = import.meta.glob<ResourceKey>(['./locales/*/*.json', '!./locales/en/*.json'], { import: 'default' });
// Dev builds also load the test-only language, so the dev route can switch to it. Production drops the branch.
const testCatalogs: Record<string, Loader> = import.meta.env.DEV
  ? import.meta.glob<ResourceKey>('./testLocales/*/*.json', { import: 'default' })
  : {};

/** Each catalog loader by `language/namespace`. */
const catalogs = new Map<string, Loader>(
  Object.entries({ ...others, ...testCatalogs }).map(([path, load]) => [path.split('/').slice(-2).join('/').replace(/\.json$/, ''), load]),
);

/** The languages this build ships a catalog for, English first. */
export const SHIPPED_UI_LANGUAGES: readonly string[] = [...new Set([ENGLISH, ...[...catalogs.keys()].map((key) => key.split('/')[0])])];

startI18n({
  english: { shared, game, errors },
  namespaces: ['shared', 'game', 'errors'],
  load: (language, namespace) => catalogs.get(`${language}/${namespace}`)?.(),
});

void applyUiLanguage(SHIPPED_UI_LANGUAGES);
// The shell's copy can lag a choice saved before it listened, or be lost: resend it at each start.
sendSavedUiLanguageToShell();
