import { i18n } from './instance';
import { SITE_UI_LANGUAGES } from './siteStart';
import { pickUiLanguage } from './uiLanguage';

// The static pages that host the header (landing, privacy) each have one language: the header follows the page's
// root `lang`, never the saved choice or the device. The page owns its root element, so it stays as written.
/** Settles once the page's language and its catalog are ready, so the header never renders in another language. */
export const pageLanguageReady: Promise<unknown> = i18n.changeLanguage(pickUiLanguage({ saved: null, platform: document.documentElement.lang, device: [], shipped: SITE_UI_LANGUAGES }));
