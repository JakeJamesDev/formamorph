import { pickUiLanguage, textDirection } from '../../electron/uiLanguage.cjs';
import { i18n } from './instance';

export { pickUiLanguage, textDirection };

/** The per-device saved choice. One origin serves the landing page, the account site and the web app, so they share it. */
export const SAVED_UI_LANGUAGE_KEY = 'FORMAMORPH_uiLanguage';

/** The saved choice, or null when none is stored or storage is unreadable. */
export function readSavedUiLanguage(): string | null {
  try {
    return localStorage.getItem(SAVED_UI_LANGUAGE_KEY) || null;
  } catch {
    return null;
  }
}

function writeSavedUiLanguage(tag: string | null): void {
  try {
    if (tag) localStorage.setItem(SAVED_UI_LANGUAGE_KEY, tag);
    else localStorage.removeItem(SAVED_UI_LANGUAGE_KEY);
  } catch {
    // Storage refused: the choice lasts until the page closes.
  }
}

/** The device's preferred languages, most preferred first. */
export function deviceLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') return [];
  if (navigator.languages?.length) return navigator.languages;
  return navigator.language ? [navigator.language] : [];
}

/** Sets the root element's `lang` and `dir` to a language. */
export function applyRootLanguage(tag: string, root: HTMLElement = document.documentElement): void {
  root.lang = tag;
  root.dir = textDirection(tag);
}

let latestApply = 0;

/** Picks the UI Language, switches the shared instance to it, loading its catalog on demand, then sets the root element. */
export async function applyUiLanguage(shipped: readonly string[]): Promise<string> {
  const call = ++latestApply;
  // The platform slot stays empty until a platform supplies one.
  const language = pickUiLanguage({ saved: readSavedUiLanguage(), platform: null, device: deviceLanguages(), shipped });
  // Always called: a change still loading would otherwise finish after this one.
  await i18n.changeLanguage(language);
  // A later call owns the root element; the text switches in the same order.
  if (call === latestApply) applyRootLanguage(language);
  return language;
}

/** Saves a choice, or clears it with null, and applies the result without a restart. */
export function setUiLanguage(tag: string | null, shipped: readonly string[]): Promise<string> {
  writeSavedUiLanguage(tag);
  return applyUiLanguage(shipped);
}
