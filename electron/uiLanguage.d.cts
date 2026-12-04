export interface UiLanguageInputs {
  /** The per-device saved choice, when one is stored. */
  saved?: string | null;
  /** A language the platform names, such as Steam's game language. */
  platform?: string | null;
  /** The device's preferred languages, most preferred first. */
  device?: readonly string[] | null;
  /** The languages the build ships a catalog for. */
  shipped: readonly string[];
}
export function pickUiLanguage(inputs: UiLanguageInputs): string;
export function textDirection(tag: string): 'ltr' | 'rtl';
