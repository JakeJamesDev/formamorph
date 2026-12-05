import 'i18next';
import type errors from './locales/en/errors.json';
import type editor from './locales/en/editor.json';
import type game from './locales/en/game.json';
import type help from './locales/en/help.json';
import type landing from './locales/en/landing.json';
import type play from './locales/en/play.json';
import type settings from './locales/en/settings.json';
import type shared from './locales/en/shared.json';
import type shell from './locales/en/shell.json';
import type site from './locales/en/site.json';

// English types every key: a key missing from these files fails typecheck.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: false;
    enableSelector: 'strict';
    resources: { shared: typeof shared; game: typeof game; play: typeof play; editor: typeof editor; settings: typeof settings; help: typeof help; site: typeof site; landing: typeof landing; shell: typeof shell; errors: typeof errors };
  }
}
