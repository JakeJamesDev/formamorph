import 'i18next';
import type errors from './locales/en/errors.json';
import type game from './locales/en/game.json';
import type landing from './locales/en/landing.json';
import type shared from './locales/en/shared.json';
import type shell from './locales/en/shell.json';
import type site from './locales/en/site.json';

// English types every key: a key missing from these files fails typecheck.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: false;
    enableSelector: 'strict';
    resources: { shared: typeof shared; game: typeof game; site: typeof site; landing: typeof landing; shell: typeof shell; errors: typeof errors };
  }
}
