import { SITE_UI_LANGUAGES } from './siteStart';
import { applyUiLanguage } from './uiLanguage';

export { SITE_UI_LANGUAGES };
export { appliedUiLanguage } from './uiLanguage';

// The account pages follow the device's UI Language.
void applyUiLanguage(SITE_UI_LANGUAGES);
