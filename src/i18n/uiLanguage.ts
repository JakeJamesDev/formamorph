import { pickUiLanguage, textDirection } from '../../electron/uiLanguage.cjs';
import { i18n, UI_LANGUAGE_SET_EVENT } from './instance';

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

type ShellBridge = { setUiLanguage?: (tag: string | null) => Promise<boolean> };

/** Sends the saved choice to the desktop shell, which keeps its own copy for its dialogs. A no-op outside the desktop app. */
export function sendSavedUiLanguageToShell(tag: string | null = readSavedUiLanguage()): void {
  const shell = typeof window === 'undefined' ? undefined : (window as { formamorphDesktop?: ShellBridge }).formamorphDesktop;
  shell?.setUiLanguage?.(tag).catch(() => {
    // The shell keeps its last copy.
  });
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
let applied: string | undefined;
let firstApplied: Promise<void>;
let markFirstApplied: () => void;

function resetFirstApplied(): void {
  firstApplied = new Promise((resolve) => { markFirstApplied = resolve; });
}
resetFirstApplied();

/** The UI Language the latest finished apply picked; undefined before the first apply finishes. */
export const appliedUiLanguage = (): string | undefined => applied;

/** Resolves with the applied UI Language once the first apply finishes; stays pending until then. */
export async function whenUiLanguageApplied(): Promise<string> {
  await firstApplied;
  return applied as string;
}

/** Forgets every apply, so a test can start before the first one. */
export function forgetAppliedUiLanguageForTests(): void {
  applied = undefined;
  resetFirstApplied();
}

/** Picks the UI Language, switches the shared instance to it, loading its catalog on demand, then sets the root element. */
export async function applyUiLanguage(shipped: readonly string[]): Promise<string> {
  const call = ++latestApply;
  // The platform slot stays empty until a platform supplies one.
  const language = pickUiLanguage({ saved: readSavedUiLanguage(), platform: null, device: deviceLanguages(), shipped });
  // Always called: a change still loading would otherwise finish after this one.
  await i18n.changeLanguage(language);
  // A later call owns the root element and the applied tag; the text switches in the same order.
  if (call === latestApply) {
    applied = language;
    applyRootLanguage(language);
    markFirstApplied();
  }
  return language;
}

/** Saves a shipped language as the choice without applying it, for a page that keeps its own language. */
export function saveUiLanguage(tag: string): void {
  writeSavedUiLanguage(tag);
  sendSavedUiLanguageToShell(tag);
  i18n.emit(UI_LANGUAGE_SET_EVENT, tag);
}

/** Saves a choice, or clears it with null, and applies the result without a restart. */
export async function setUiLanguage(tag: string | null, shipped: readonly string[]): Promise<string> {
  writeSavedUiLanguage(tag);
  sendSavedUiLanguageToShell(tag);
  const language = await applyUiLanguage(shipped);
  i18n.emit(UI_LANGUAGE_SET_EVENT, language);
  return language;
}
