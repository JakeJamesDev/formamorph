import { API_BASE_URL } from '@/lib/apiBase';
import AuthService from '@/services/AuthService';
import { authHeaders } from '@/services/authRequest';
import type { SupporterTier } from '@/types';
import { i18n } from '@/i18n/instance';

/** The caller's own Patreon link, as the server reports it. */
export type PatreonStatus =
  | { linked: false }
  | { linked: true; tier: SupporterTier | null; since: string | null; showFlair: boolean };

/** A refusal from a Patreon route. `code` is the server's machine code when it sent one. */
export class PatreonError extends Error {
  override name = 'PatreonError';

  constructor(message: string, readonly code: string | null = null) {
    super(message);
  }
}

/** Send one authenticated request to a Patreon route and return its `data`. */
async function request<T>(path: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', failure: string, body?: unknown): Promise<T> {
  if (!AuthService.token) throw new PatreonError(i18n.t(($) => $.shared.services.patreon.notAuthenticated));

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/users/me/patreon${path}`, {
      method,
      headers: authHeaders(body !== undefined),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new PatreonError(failure);
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new PatreonError(payload.error || payload.message || failure, payload.code ?? null);
  }

  return payload.data as T;
}

/** One row of the Supporters wall, in the order the server sends. */
export interface Supporter {
  id: string;
  username: string;
  avatarUrl: string | null;
  tier: SupporterTier;
  since: string | null;
}

/** The account calls behind the Patreon section. */
export const PatreonService = {
  /** Patreon's approval page for this account. The caller sends the browser there. */
  async startLink(): Promise<string> {
    const { url } = await request<{ url: string }>('/link', 'POST', i18n.t(($) => $.shared.services.patreon.couldNotStartLinkTryAgain));
    return url;
  },

  getStatus: () => request<PatreonStatus>('', 'GET', i18n.t(($) => $.shared.services.patreon.couldNotReadYourPatreonStatus)),

  /** Finish a link. The token comes from the callback's redirect, and the signed-in user must own the pending link. */
  confirm: (token: string) =>
    request<PatreonStatus>('/confirm', 'POST', i18n.t(($) => $.shared.services.patreon.couldNotFinishLinkTryAgain), { token }),

  setShowFlair: (showFlair: boolean) =>
    request<PatreonStatus>('', 'PATCH', i18n.t(($) => $.shared.services.patreon.couldNotSaveFlairSetting), { showFlair }),

  unlink: () => request<PatreonStatus>('', 'DELETE', i18n.t(($) => $.shared.services.patreon.couldNotUnlinkPatreon)),

  /** The public Supporters wall. Needs no sign-in. */
  async getSupporters(): Promise<Supporter[]> {
    const failure = i18n.t(($) => $.shared.services.patreon.couldNotLoadListOfSupporters);
    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}/patreon/supporters`);
    } catch {
      throw new PatreonError(failure);
    }

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new PatreonError(payload.error || failure, payload.code ?? null);
    return payload.data as Supporter[];
  },
};
