import type { ResourceKey } from 'i18next';
import errors from './locales/en/errors.json';
import game from './locales/en/game.json';
import shared from './locales/en/shared.json';
import { startI18n } from './instance';

// One lazy chunk per language and namespace; English is in the main bundle above.
const others = import.meta.glob<ResourceKey>(['./locales/*/*.json', '!./locales/en/*.json'], { import: 'default' });

startI18n({
  english: { shared, game, errors },
  namespaces: ['shared', 'game', 'errors'],
  load: (language, namespace) => others[`./locales/${language}/${namespace}.json`]?.(),
});
