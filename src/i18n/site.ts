import { i18n } from './instance';
import { SITE_UI_LANGUAGES } from './siteStart';
import { applyUiLanguage } from './uiLanguage';

export { SITE_UI_LANGUAGES };

/** The applied UI Language, for the API requests' `Accept-Language`; undefined until the first apply. */
export const appliedUiLanguage = (): string | undefined => i18n.language;

// The account pages follow the device's UI Language.
void applyUiLanguage(SITE_UI_LANGUAGES);
