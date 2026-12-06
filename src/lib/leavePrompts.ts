/**
 * What the app asks before a player leaves something they would lose. One copy each, because two routes
 * out of the same place must not word the question differently.
 */
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';

/** Leaving a playthrough: the in-game Exit, and the Android back button. */
export const EXIT_TO_MENU_PROMPT = {
  get title() { return i18n.t(($) => $.game.leavePrompts.exitToMenuTitle); },
  get description() { return i18n.t(($) => $.game.leavePrompts.exitToMenu); },
} as const;

/** Closing the Android app from its first screen. */
export const CLOSE_APP_PROMPT = {
  get title() { return i18n.t(($) => $.game.leavePrompts.closeAppTitle); },
  get description() { return i18n.t(($) => $.game.leavePrompts.closeApp); },
} as const;

/** The close-app title as the Formaquestion prompt's surface labels read it (Q7). */
export const CLOSE_APP_TITLE = fixedEnglish('Close Formamorph');
