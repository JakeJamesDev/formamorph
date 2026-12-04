import type { ResourceKey } from 'i18next';
import { afterEach } from 'vitest';
import { ENGLISH, i18n, NAMESPACES, startI18n } from '@/i18n/instance';
import errors from '@/i18n/locales/en/errors.json';
import game from '@/i18n/locales/en/game.json';
import landing from '@/i18n/locales/en/landing.json';
import shared from '@/i18n/locales/en/shared.json';
import shell from '@/i18n/locales/en/shell.json';
import site from '@/i18n/locales/en/site.json';

// Only test languages load on demand here; the shipped ones are not needed while English is the only one.
const testCatalogs = import.meta.glob<ResourceKey>('../i18n/testLocales/*/*.json', { import: 'default' });

startI18n({
  english: { shared, game, site, landing, shell, errors },
  namespaces: NAMESPACES,
  load: (language, namespace) => testCatalogs[`../i18n/testLocales/${language}/${namespace}.json`]?.(),
});

afterEach(async () => {
  if (i18n.language !== ENGLISH) await i18n.changeLanguage(ENGLISH);
});
