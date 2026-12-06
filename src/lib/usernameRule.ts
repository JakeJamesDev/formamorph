import { i18n } from '@/i18n/instance';

/** Attributes for a username box, so a mobile keyboard leaves the name as typed. */
/* eslint-disable no-restricted-syntax -- input attribute values */
export const USERNAME_INPUT_PROPS = {
  autoCapitalize: 'off',
  autoCorrect: 'off',
  spellCheck: false,
} as const;
/* eslint-enable no-restricted-syntax */

/** Help line under the Username field. Doubles as the error text for every rule failure. */
export const usernameRuleHelp = (): string => i18n.t(($) => $.shared.usernameRule.help);

/** Shown when the server refuses a name another account already holds, ignoring case. */
export const usernameTakenMessage = (): string => i18n.t(($) => $.shared.usernameRule.taken);

/** Shown when a rename fails and the server gave no text. */
export const usernameRenameFailedMessage = (): string => i18n.t(($) => $.shared.usernameRule.renameFailed);

/** The rename screen's intro, naming the current name when there is one. */
export const usernameRenameIntro = (currentName?: string): string => (currentName
  ? i18n.t(($) => $.shared.usernameRule.renameIntroNamed, { name: currentName })
  : i18n.t(($) => $.shared.usernameRule.renameIntro));

// The server applies the same rule; `usernameRuleCases.json` is copied from its `tests/fixtures/usernameRuleCases.json`.
const USERNAME_PATTERN = /^[A-Za-z0-9_-]+(?: [A-Za-z0-9_-]+)*$/;
const USERNAME_MIN = 3;
const USERNAME_MAX = 20;

/** A stored name in its link form: each space becomes `_`, capitals stay. Profile links and `@` inserts use it. */
export const usernameLinkForm = (username: string): string => username.replace(/ /g, '_');

/** The site path of a player's profile, `/u/<link form>`. */
export const usernameProfilePath = (username: string): string => `/u/${encodeURIComponent(usernameLinkForm(username))}`;

export type UsernameVerdict =
  | { ok: true; username: string }
  | { ok: false; error: string };

/** Trims the typed name, collapses space runs, then checks it against the rule. `username` is the collapsed name to send. */
export function checkUsername(typed: string): UsernameVerdict {
  const username = typed.trim().replace(/ {2,}/g, ' ');
  if (!username) return { ok: false, error: i18n.t(($) => $.shared.usernameRule.enterUsername) };
  const sized = username.length >= USERNAME_MIN && username.length <= USERNAME_MAX;
  if (!sized || !USERNAME_PATTERN.test(username)) return { ok: false, error: usernameRuleHelp() };
  return { ok: true, username };
}
