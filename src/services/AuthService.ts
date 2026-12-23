import { API_BASE_URL } from '@/lib/apiBase';
import { usernameRenameFailedMessage, usernameRuleHelp, usernameTakenMessage, checkUsername } from '@/lib/usernameRule';
import type { AuthUser, EmailMarker } from '@/types';
import { DetailedError } from '@/lib/errorDetails';
import { codedResponseError, readFailure, responseError } from './responseError';
import { i18n, UI_LANGUAGE_SET_EVENT } from '@/i18n/instance';
import { whenUiLanguageApplied } from '@/i18n/uiLanguage';

/** The code the server returns when a flagged account's write is refused until it renames. */
export const USERNAME_RENAME_REQUIRED = 'USERNAME_RENAME_REQUIRED';

/** A refused registration or rename, with the rule module's text for the two username codes. */
async function usernameRefusal(response: Response, fallback: string) {
  const failure = await codedResponseError(response, fallback);
  if (failure.code === 'USERNAME_TAKEN') failure.message = usernameTakenMessage();
  if (failure.code === 'USERNAME_INVALID') failure.message = usernameRuleHelp();
  return failure;
}

/** The code the server refuses a mail with when the address is marked undeliverable. */
export const EMAIL_UNDELIVERABLE = 'EMAIL_UNDELIVERABLE';

/** Why mail to the address stopped, or `unknown` when the refusal came without a reason. */
export type EmailNoticeReason = EmailMarker | 'unknown';

/** Whether a value names a marker reason the client knows. */
export function isEmailMarker(value: unknown): value is EmailMarker {
  return value === 'bounce' || value === 'complaint';
}

/** The marker an account record carries, read defensively off the server's field. */
export function emailMarkerOf(user: AuthUser | null | undefined): EmailMarker | null {
  const marker = user?.emailMarker;
  return isEmailMarker(marker) ? marker : null;
}

/** What a sign-in tells the caller beyond the session it establishes. */
export interface LoginResult {
  /** The sign-in found a pending account deletion and called it off. Worth saying out loud. */
  deletionCancelled: boolean;
}

/** What writing or re-mailing an address leaves behind. */
export interface EmailOutcome {
  /** Whether the address on file is proven. */
  emailVerified: boolean;
  /** Whether the verification mail went out. Delivery runs through somebody else's service, so an
   *  address can be saved and the mail still not sent; the caller offers another try. */
  mailSent: boolean;
  /** Set when the server refused because the address is marked; nothing was sent. */
  undeliverable: EmailNoticeReason | null;
}

/** How opening a verification link ended. A dead link is an expected outcome rather than a failure, so
 *  it comes back instead of being thrown: the page has a different thing to say for each. */
export type VerifyEmailResult =
  | { verified: true; email: string | null }
  | {
      verified: false;
      /** The server refused the link itself — expired, or already used. False when the request never
       *  reached an answer, which is a different sentence and a different next step. */
      spent: boolean;
      /** The server refused the link because mail to the address bounced or was reported as spam. */
      undeliverable: boolean;
      message: string;
    };

/** How consuming a password-reset token ended. */
export type PasswordResetResult =
  | { reset: true }
  | { reset: false; message: string };

/** Singleton holding the auth token and current user, mirrored to `localStorage`. Default-exported as
 *  one shared instance; the constructor rehydrates both from storage (tolerating a corrupt user blob)
 *  and then follows the `storage` event, so a sign-in or sign-out in another tab reaches this one. */
class AuthService {
  API_URL: string;
  tokenKey: string;
  userKey: string;
  token: string | null;
  currentUser: AuthUser | null;
  /** Told whenever the held session ends, so a surface keeping its own copy of the identity can drop it.
   *  Signing out is raised from more than one place now — the profile dialog, the privacy prompt, and a
   *  401 answering any request — and only this service sees all three. */
  private sessionEndedListeners = new Set<() => void>();
  /** Told when another tab hands this one a signed-in session, so a surface holding its own copy of the
   *  identity can pick it up. The site pages and the game are separate builds on one origin, so a sign-in
   *  on either reaches the other only through the `storage` event below. */
  private sessionAdoptedListeners = new Set<() => void>();
  /** Told whenever the held identity changes, including local writes and foreign avatar updates. */
  private sessionChangedListeners = new Set<() => void>();
  /** The profile read in flight, so {@link endIfExpired} joins it instead of asking twice. */
  private profileRead: Promise<unknown> | null = null;
  /** The last token a profile read ended the session over. */
  private expiredToken: string | null = null;

  constructor() {
    this.API_URL = API_BASE_URL;
    this.tokenKey = 'authToken';
    this.userKey = 'currentUser';
    const stored = this.readStoredSession();
    this.token = stored.token;
    this.currentUser = stored.user;

    // Never removed: the singleton lives as long as the document does. A signed-out change sends nothing.
    i18n.on(UI_LANGUAGE_SET_EVENT, (tag: string) => { void this.reportUiLanguage(tag); });
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', this.handleStorage);
    }
  }

  /** The token and user as `localStorage` currently holds them, tolerating a corrupt user blob. */
  private readStoredSession(): { token: string | null; user: AuthUser | null } {
    // A browser set to refuse site data throws on the read rather than answering null, and an unreadable
    // user blob throws on the parse. Unguarded, either would throw during construction and again on
    // every foreign write — inside an event handler, where nothing would catch it.
    try {
      const token = localStorage.getItem(this.tokenKey);
      let user: AuthUser | null = null;
      try {
        user = JSON.parse(localStorage.getItem(this.userKey) || 'null');
      } catch {
        user = null;
      }
      return { token, user };
    } catch {
      return { token: null, user: null };
    }
  }

  /**
   * Follow a sign-in or sign-out another tab performed.
   *
   * The `storage` event fires only in the other tabs, which is the whole case: signing in at `/login`
   * has to reach an open `/play/`, and signing out at either has to reach the other. The write itself
   * is already done by the time this runs, so the stored values are read back rather than taken from
   * the event — one event carries one key, and the session is two.
   */
  private handleStorage = (event: StorageEvent) => {
    // A null key is `localStorage.clear()`, which takes the session with it.
    if (event.key !== null && event.key !== this.tokenKey && event.key !== this.userKey) return;

    const { token, user } = this.readStoredSession();
    const unchanged = token === this.token
      && JSON.stringify(user ?? null) === JSON.stringify(this.currentUser ?? null);
    if (unchanged) return;

    const wasAuthenticated = !!this.token;
    this.token = token;
    this.currentUser = user;
    this.notify(this.sessionChangedListeners);

    // A foreign sign-out reaches the same listeners a local one does: every surface that drops an
    // identity is already subscribed there, and the two cases want the same thing done.
    if (wasAuthenticated && !token) this.notify(this.sessionEndedListeners);
    if (token) this.notify(this.sessionAdoptedListeners);
  };

  /** Run every listener, isolating each: one throwing must not strand the others or escape the caller. */
  private notify(listeners: Set<() => void>) {
    listeners.forEach((listener) => {
      try {
        listener();
      } catch (error) {
        console.error('A session listener failed:', error);
      }
    });
  }

  /** Whether a token is held (presence check only — does not validate it against the server). */
  isAuthenticated() {
    return !!this.token;
  }

  getCurrentUser() {
    return this.currentUser;
  }

  /** Listen for the session ending. Returns the unsubscribe. */
  onSessionEnded(listener: () => void): () => void {
    this.sessionEndedListeners.add(listener);
    return () => { this.sessionEndedListeners.delete(listener); };
  }

  /** Listen for another tab handing this one a signed-in session. Returns the unsubscribe. */
  onSessionAdopted(listener: () => void): () => void {
    this.sessionAdoptedListeners.add(listener);
    return () => { this.sessionAdoptedListeners.delete(listener); };
  }

  /** Listen for any local or foreign change to the held session. Returns the unsubscribe. */
  onSessionChanged(listener: () => void): () => void {
    this.sessionChangedListeners.add(listener);
    return () => { this.sessionChangedListeners.delete(listener); };
  }

  /** Authenticate, persist the token, then adopt or fetch the user profile; rethrows on failure.
   *  Reports whether the sign-in cancelled a pending deletion, which is the only place that is said. */
  async login(username: string, password: string): Promise<LoginResult> {
    try {
      const response = await fetch(`${this.API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      if (!response.ok) throw await responseError(response, i18n.t(($) => $.shared.services.auth.loginFailed));

      const data = await response.json();

      this.token = data.token;
      localStorage.setItem(this.tokenKey, data.token);

      // If the login response includes user data, store it
      if (data.user) {
        this.adoptUser(data.user);
      } else {
        // Otherwise, fetch user profile
        await this.loadProfile();
      }

      void this.reportUiLanguage();
      return { deletionCancelled: data.deletionCancelled === true };
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  }

  /** Validate credentials client-side, register, persist the token, and resolve the user profile
   *  (falling back to a bare `{username}` if the server returns none); rethrows on failure. */
  async register(typedUsername: string, password: string, email = '') {
    try {
      // Validate username and password according to server requirements
      const verdict = checkUsername(typedUsername);
      if (!verdict.ok) throw new Error(verdict.error);
      const username = verdict.username;

      if (!password || password.length < 6) {
        throw new Error(i18n.t(($) => $.shared.services.auth.passwordTooShort));
      }

      // Validate email format if provided
      if (email && !this.isValidEmail(email)) {
        throw new Error(i18n.t(($) => $.shared.services.auth.enterValidEmail));
      }

      const requestBody: { username: string; password: string; email?: string } = { username, password };
      if (email) {
        requestBody.email = email;
      }

      const response = await fetch(`${this.API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      // A taken name and a taken address are two sentences with two different fixes — pick another name,
      // or recover the account holding the address — so the server's text is shown, except for a name refusal.
      if (!response.ok) {
        throw await usernameRefusal(response, i18n.t(($) => $.shared.services.auth.registrationFailed));
      }

      const data = await response.json();

      this.token = data.token;
      localStorage.setItem(this.tokenKey, data.token);

      // If the registration response includes user data, store it
      if (data.user) {
        this.adoptUser(data.user);
      } else {
        // Otherwise, fetch user profile
        await this.loadProfile();
      }

      // If we still don't have a username, create a basic user object with the username
      if (!this.currentUser || !this.currentUser.username) {
        this.adoptUser({ username });
      }

      void this.reportUiLanguage();
      return true;
    } catch (error) {
      console.error('Registration error:', error);
      throw error;
    }
  }

  /**
   * Tell the account the UI Language this device shows. The last report wins on the server.
   *
   * Never throws and shows nothing on failure: the next sign-in, change, or restored session retries.
   *
   * @param tag - The applied UI Language; defaults to it once the first apply finishes
   */
  async reportUiLanguage(tag?: string): Promise<void> {
    tag ??= await whenUiLanguageApplied();
    if (!this.token || !tag) return;
    try {
      await fetch(`${this.API_URL}/users/me/language`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`
        },
        body: JSON.stringify({ language: tag })
      });
    } catch {
      // Silent by design.
    }
  }

  /** Fetch and cache the profile for the held token, then report the UI Language when the account's
   *  stored one differs (a restored session). A `401` triggers `logout()` and returns `null`.
   *  On other errors falls back to any stored/known user rather than clearing it. */
  async fetchUserProfile() {
    const read = this.loadProfile();
    this.profileRead = read;
    try {
      const user = await read;
      if (user) void this.reportIfAccountDiffers(user.language);
      return user;
    } finally {
      if (this.profileRead === read) this.profileRead = null;
    }
  }

  /**
   * Check a session after the server answered another request `401`, and end it when the profile read is
   * refused too. One refusal is not enough: the token may already be replaced.
   *
   * @param token - The token the refused request carried
   * @returns Whether this check ended the session. False when a profile read in flight settled it instead.
   */
  async endIfExpired(token: string): Promise<boolean> {
    if (this.profileRead) {
      await this.profileRead.catch(() => null);
      return false;
    }
    if (!this.holds(token)) return false;
    this.expiredToken = null;
    await this.fetchUserProfile().catch(() => null);
    return this.expiredToken === token;
  }

  /** Whether `token` is still the session in use. Another tab's sign-in shows in storage before its event
   *  arrives; an empty storage is not a newer session. */
  private holds(token: string): boolean {
    const stored = this.readStoredSession().token;
    return this.token === token && (stored === null || stored === token);
  }

  /** Reports the applied UI Language once it applies, when the account holds another. */
  private async reportIfAccountDiffers(accountLanguage: string | null | undefined): Promise<void> {
    const applied = await whenUiLanguageApplied();
    if (accountLanguage !== applied) await this.reportUiLanguage(applied);
  }

  /** The profile read behind `fetchUserProfile`, without the language report. */
  private async loadProfile() {
    try {
      const { token } = this;
      if (!token) return null;

      const response = await fetch(`${this.API_URL}/auth/me`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      // A reply about a session that has since ended or been replaced says nothing about the one held now.
      if (!this.holds(token)) return this.currentUser;

      if (!response.ok) {
        if (response.status === 401) {
          // Token expired or invalid
          this.expiredToken = token;
          this.logout();
          return null;
        }
        throw await responseError(response, i18n.t(($) => $.shared.services.auth.failedFetchUserProfile));
      }

      const userData = await response.json();
      if (!this.holds(token)) return this.currentUser;

      // Handle different possible response structures
      let userObject = userData;
      if (userData.user) {
        userObject = userData.user;
      }

      // Ensure we have a username
      if (!userObject.username && this.currentUser && this.currentUser.username) {
        userObject.username = this.currentUser.username;
      }

      this.adoptUser(userObject);

      return userObject;
    } catch (error) {
      console.error('Error fetching user profile:', error);

      // If we have a username from login/register, create a basic user object
      if (!this.currentUser || !this.currentUser.username) {
        const storedUser = JSON.parse(localStorage.getItem(this.userKey) || 'null');
        if (storedUser && storedUser.username) {
          this.adoptUser(storedUser);
        }
      }

      return this.currentUser;
    }
  }

  /** Change the password for the held token, adopting the replacement token the server issues; throws if
   *  unauthenticated or the request fails. Changing the password retires every token signed under the old
   *  one, this session's included — without adopting the replacement the next request would 401. */
  async changePassword(currentPassword: string, newPassword: string) {
    try {
      if (!this.token) throw new Error(i18n.t(($) => $.shared.services.auth.notAuthenticated));

      const response = await fetch(`${this.API_URL}/auth/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`
        },
        body: JSON.stringify({ currentPassword, newPassword })
      });

      // A suspended account's rejection lands here and is worth showing verbatim.
      if (!response.ok) throw await responseError(response, i18n.t(($) => $.shared.services.auth.failedChangePassword));

      // Tolerated as absent so an app pointed at a server predating the replacement token keeps working:
      // that session stays valid there, because nothing retired it.
      const data = await response.json().catch(() => ({}));
      if (data.token) {
        this.token = data.token;
        localStorage.setItem(this.tokenKey, data.token);
      }

      return true;
    } catch (error) {
      console.error('Change password error:', error);
      throw error;
    }
  }

  /** Ask for a password-reset mail by username or email. */
  async requestPasswordReset(account: string): Promise<void> {
    const response = await fetch(`${this.API_URL}/auth/request-password-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account })
    });

    if (!response.ok) throw await responseError(response, i18n.t(($) => $.shared.services.auth.failedRequestPasswordReset));
  }

  /** Replace the password named by a reset token. */
  async resetPassword(token: string, newPassword: string): Promise<PasswordResetResult> {
    const response = await fetch(`${this.API_URL}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, newPassword })
    });

    if (!response.ok) {
      const failure = await codedResponseError(response, i18n.t(($) => $.shared.services.auth.failedResetPassword));
      if (failure.code === 'TOKEN_INVALID') {
        return { reset: false, message: failure.message };
      }
      throw failure;
    }

    return { reset: true };
  }

  /**
   * Set or replace the address on the signed-in account.
   *
   * The account record the server answers with is adopted whole, so the address and its verified state
   * are read back from the one place every surface already reads the identity from.
   *
   * @param email - The address to write. An empty one is refused by the server; removing an address is
   *   not offered at all
   * @returns Whether the address is proven, and whether the verification mail went out
   */
  async setEmail(email: string): Promise<EmailOutcome> {
    if (!this.token) throw new Error(i18n.t(($) => $.shared.services.auth.notAuthenticated));

    const response = await fetch(`${this.API_URL}/auth/email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.token}`
      },
      body: JSON.stringify({ email })
    });

    // A taken address and a spent mail budget both land here, and each sentence is the one thing the
    // reader has to act on. A marked address is saved and answered with the account, so it is an outcome.
    if (!response.ok) {
      const failure = await readFailure(response, i18n.t(($) => $.shared.services.auth.failedSaveEmailAddress));
      const user = (failure.body as { user?: AuthUser }).user;
      if (failure.body.code !== EMAIL_UNDELIVERABLE) throw new DetailedError(failure.message, failure.details, response.status);
      if (user) this.adoptUser(user);
      return { emailVerified: false, mailSent: false, undeliverable: emailMarkerOf(user) ?? 'unknown' };
    }

    const data = await response.json().catch(() => ({}));
    if (data.user) this.adoptUser(data.user as AuthUser);

    return { emailVerified: data.user?.emailVerified === true, mailSent: data.mailSent === true, undeliverable: null };
  }

  /**
   * Replace a flagged account's username and adopt the account the server answers with.
   *
   * The server refuses an unflagged account, so this is the rename screen's call only, shared by the
   * game and the site.
   *
   * @param typed - The name as typed; it is trimmed and checked against the rule before it is sent
   * @returns The adopted account, which no longer carries a rename demand
   */
  async renameUsername(typed: string): Promise<AuthUser> {
    const verdict = checkUsername(typed);
    if (!verdict.ok) throw new Error(verdict.error);
    if (!this.token) throw new Error(i18n.t(($) => $.shared.services.auth.notAuthenticated));

    const response = await fetch(`${this.API_URL}/auth/username`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.token}`
      },
      body: JSON.stringify({ username: verdict.username })
    });

    if (!response.ok) {
      throw await usernameRefusal(response, usernameRenameFailedMessage());
    }

    const data = await response.json();
    const user = data.user as AuthUser;
    this.adoptUser(user);
    return user;
  }

  /**
   * The address on file and whether it is proven, read fresh from the server.
   *
   * Deliberately does not write the cached account, which `fetchUserProfile` replaces wholesale: a read
   * started on arrival can land after the reader has changed something else on the page, and putting
   * the old record back would undo it. Answers null when there is no session or the read fails, which
   * both mean "keep showing what the cached account said".
   */
  async fetchEmailState(): Promise<{ email: string | null; emailVerified: boolean; emailMarker: EmailMarker | null } | null> {
    if (!this.token) return null;

    try {
      const response = await fetch(`${this.API_URL}/auth/me`, {
        headers: { 'Authorization': `Bearer ${this.token}` }
      });
      if (!response.ok) return null;

      const data = await response.json();
      const user = data.user ?? data;

      return {
        email: (user.email as string | null | undefined) ?? null,
        emailVerified: user.emailVerified === true,
        emailMarker: emailMarkerOf(user)
      };
    } catch (error) {
      console.error('Could not read the account email state:', (error as Error).message);
      return null;
    }
  }

  /** Ask for the verification mail again, for one that never arrived. */
  async resendVerification(): Promise<EmailOutcome> {
    if (!this.token) throw new Error(i18n.t(($) => $.shared.services.auth.notAuthenticated));

    const response = await fetch(`${this.API_URL}/auth/resend-verification`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${this.token}` }
    });

    if (!response.ok) {
      const failure = await codedResponseError(response, i18n.t(($) => $.shared.services.auth.failedSendVerificationEmail));
      if (failure.code !== EMAIL_UNDELIVERABLE) throw failure;
      // This refusal names no reason, so the account read supplies it.
      const fresh = await this.fetchEmailState();
      return { emailVerified: false, mailSent: false, undeliverable: fresh?.emailMarker ?? 'unknown' };
    }

    const data = await response.json().catch(() => ({}));
    return { emailVerified: data.emailVerified === true, mailSent: data.mailSent === true, undeliverable: null };
  }

  /**
   * Prove an address by handing back the token out of the mail.
   *
   * Unauthenticated, because the link is opened wherever the mail was read and that is often not the
   * device holding the session. The token is the credential.
   *
   * @param token - The `token` query value off the verification link
   */
  async verifyEmail(token: string): Promise<VerifyEmailResult> {
    let response: Response;
    try {
      response = await fetch(`${this.API_URL}/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token })
      });
    } catch (error) {
      // Caught rather than thrown on, so a page can tell "the link is dead" from "we never asked".
      return {
        verified: false,
        spent: false,
        undeliverable: false,
        message: (error as Error).message || i18n.t(($) => $.shared.services.auth.couldNotReachServer)
      };
    }

    if (!response.ok) {
      const { body, message } = await readFailure(response, i18n.t(($) => $.shared.services.auth.verificationLinkCouldNotBeUsed));
      return { verified: false, spent: body.code === 'TOKEN_INVALID', undeliverable: body.code === EMAIL_UNDELIVERABLE, message };
    }

    const data = await response.json().catch(() => ({}));
    // A session held on this device stops saying the address is unproven — but only when the session is
    // the one the link belongs to. A mail opened in a browser signed in as somebody else would
    // otherwise stamp that account's record with an address it does not hold. Folded, because the
    // server's unique index folds too.
    const held = (this.currentUser?.email as string | null | undefined) ?? null;
    const proven = (data.email as string | null | undefined) ?? null;
    if (this.currentUser && held && proven && held.toLowerCase() === proven.toLowerCase()) {
      this.adoptUser({ ...this.currentUser, emailVerified: true });
    }

    return { verified: true, email: (data.email as string | null) ?? null };
  }

  /** Write a fresh account record into the cached user, so every surface reading it follows. */
  private adoptUser(user: AuthUser) {
    this.currentUser = user;
    localStorage.setItem(this.userKey, JSON.stringify(user));
    this.notify(this.sessionChangedListeners);
  }

  /**
   * Ask for this account to be erased once the grace period runs out.
   *
   * The password goes with the request because the session alone is not enough to end an account — a
   * stolen token must not be able to. Nothing changes until the window closes, and signing in before
   * then calls the whole thing off.
   *
   * @param password - The account's own password, re-entered
   * @param deleteContent - Whether published listings and comments go too. The server refuses a body
   *   without it, so there is no default here either
   * @returns When the erasure runs, as an ISO timestamp
   */
  async requestAccountDeletion(password: string, deleteContent: boolean): Promise<string> {
    if (!this.token) throw new Error(i18n.t(($) => $.shared.services.auth.notAuthenticated));

    const response = await fetch(`${this.API_URL}/auth/delete-account`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.token}`
      },
      body: JSON.stringify({ password, deleteContent })
    });

    // A wrong password and a suspended account both answer here, and both sentences are worth
    // showing verbatim: they are the two things the user has to act on.
    if (!response.ok) throw await responseError(response, i18n.t(($) => $.shared.services.auth.failedRequestDeletion));

    const data = await response.json().catch(() => ({}));
    return data.deletionScheduledFor as string;
  }

  /**
   * Replace the signed-in account's profile image and adopt the new URL locally.
   *
   * The cached user is updated in place rather than re-fetched: every surface reads the avatar from its
   * own DTO, and the one thing that must change immediately is the reader's own face in the header.
   *
   * @param image - A `data:image/(webp|png);base64,...` URI from the crop step
   * @returns The new avatar URL
   */
  async setAvatar(image: string): Promise<string | null> {
    if (!this.token) throw new Error(i18n.t(($) => $.shared.services.auth.notAuthenticated));

    const response = await fetch(`${this.API_URL}/users/me/avatar`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.token}`
      },
      body: JSON.stringify({ image })
    });

    // A suspended account's refusal lands here and is worth showing verbatim.
    if (!response.ok) throw await responseError(response, i18n.t(($) => $.shared.services.auth.failedSaveProfileImage));

    const data = await response.json();
    const avatarUrl: string | null = data.data?.avatarUrl ?? null;
    this.applyAvatar(avatarUrl);

    return avatarUrl;
  }

  /** Remove the signed-in account's profile image. */
  async removeAvatar(): Promise<void> {
    if (!this.token) throw new Error(i18n.t(($) => $.shared.services.auth.notAuthenticated));

    const response = await fetch(`${this.API_URL}/users/me/avatar`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${this.token}` }
    });

    if (!response.ok) throw await responseError(response, i18n.t(($) => $.shared.services.auth.failedRemoveProfileImage));

    this.applyAvatar(null);
  }

  /**
   * Clear somebody else's profile image. Admins only; the server records it in the audit log.
   *
   * @param userId - Whose image to remove
   */
  async removeUserAvatar(userId: string): Promise<void> {
    if (!this.token) throw new Error(i18n.t(($) => $.shared.services.auth.notAuthenticated));

    const response = await fetch(`${this.API_URL}/users/${userId}/avatar`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${this.token}` }
    });

    if (!response.ok) throw await responseError(response, i18n.t(($) => $.shared.services.auth.failedRemoveProfileImage));
  }

  /** Write an avatar URL into the cached user, so the header changes without a round trip. */
  applyAvatar(avatarUrl: string | null) {
    if (!this.currentUser) return;
    this.adoptUser({ ...this.currentUser, avatarUrl });
  }

  /** Loose format check for the optional registration email. */
  isValidEmail(email: string) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  /** Clear the token and user from memory and `localStorage`; also invoked on a `401` from the server. */
  logout() {
    const changed = !!this.token || this.currentUser !== null;
    this.token = null;
    this.currentUser = null;
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.userKey);
    if (changed) this.notify(this.sessionChangedListeners);
    // After the state is cleared, so a listener that reads `isAuthenticated()` sees the session gone.
    this.notify(this.sessionEndedListeners);
  }
}

export default new AuthService();
