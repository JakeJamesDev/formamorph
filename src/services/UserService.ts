import type { ActivePause, AddressPause, FeedItem, FollowedUser, LikeGiven, LinkedAccount, ProfileCreation, PublicProfile } from '@/types';
import { kindOf, kindParam } from '@/lib/catalogKinds';
import { likeCountOf } from '@/lib/likeCount';
import { moderationStatus } from '@/lib/listingModeration';
import { API_BASE_URL } from '@/lib/apiBase';
import AuthService from '@/services/AuthService';
import { authHeaders } from '@/services/authRequest';
import { failureFromText, responseError } from '@/services/responseError';
import { DetailedError } from '@/lib/errorDetails';
import { i18n } from '@/i18n/instance';

/**
 * A catalog row as the server sends it, narrowed to the fields a profile listing reads.
 *
 * Snake_case because that is the table's vocabulary, and `_id` alongside `id` because rows have carried
 * both since the store the catalog was moved off of.
 */
interface RawCreation {
  _id?: string;
  id?: string;
  name: string;
  kind?: string;
  thumbnail_file?: string | null;
  placeholder?: boolean;
  downloads?: number;
  comment_count?: number;
  likes?: number;
  likesHidden?: boolean;
  likesPrivate?: boolean;
  updated_at: string;
  created_at: string;
  quarantined_at?: string | null;
  moderation_state?: string;
  has_pending_update?: boolean;
}

/**
 * The public face of an account: what a stranger sees when they click a name.
 *
 * Fetched on demand rather than carried by every author DTO — a listing, a comment and a reply each
 * already name their author, and hanging a signup date off all of them would send the same fields a
 * hundred times to fill one popup nobody may open.
 */
class UserService {
  private apiUrl: string;

  constructor() {
    this.apiUrl = API_BASE_URL;
  }

  /** Where a profile's avatar resolves against. */
  get API_URL(): string {
    return this.apiUrl;
  }

  /**
   * Read one account's public profile.
   *
   * The token is optional but sent when there is one: the endpoint is open to signed-out visitors, and
   * it is the token that decides whether `following` comes back at all. Without it the reader's own
   * follow state is missing, and the button opens saying Follow to somebody who already does.
   *
   * @param userId - Whose profile to read
   * @returns Their public profile
   */
  async fetchProfile(userId: string): Promise<PublicProfile> {
    const response = await fetch(`${this.apiUrl}/users/${encodeURIComponent(userId)}/profile`, {
      headers: authHeaders(),
    });
    const body = await this.unwrap<{ data: PublicProfile }>(response, i18n.t(($) => $.shared.services.users.failedLoadProfile));

    return this.withCounts(body.data);
  }

  /**
   * A profile whose three counts are numbers.
   *
   * They are read straight onto the screen, so they are coerced once here rather than defaulted at each
   * place that draws them. A server that predates them sends none — the client can reach people before
   * the server it talks to is updated — and a missing number would render as an icon beside nothing.
   */
  private withCounts(profile: PublicProfile): PublicProfile {
    return {
      ...profile,
      followers: Number(profile.followers) || 0,
      likes: Number(profile.likes) || 0,
      downloads: Number(profile.downloads) || 0,
    };
  }

  /**
   * Read one account's public profile by the name in a shared link.
   *
   * The site's profile URL carries a username, not the UUID every other profile call takes, so this is
   * the one read that starts from a name. A name nobody has answers null rather than throwing: so does a
   * suspended account, which the endpoint refuses identically on purpose — a page that said "suspended"
   * would be a way to ask the server who is suspended.
   *
   * @param username - The name out of the address bar
   * @returns Their public profile, or null when there is no profile to show
   */
  async fetchProfileByUsername(username: string): Promise<PublicProfile | null> {
    const response = await fetch(
      `${this.apiUrl}/users/by-username/${encodeURIComponent(username)}/profile`,
      { headers: authHeaders() }
    );

    if (response.status === 404) return null;

    const body = await this.unwrap<{ data: PublicProfile }>(response, i18n.t(($) => $.shared.services.users.failedLoadProfile));

    return this.withCounts(body.data);
  }

  /**
   * What somebody has published, newest first.
   *
   * Asks for every kind in one request and lets the caller split it: three requests to fill one list
   * would be three round trips to draw the same rows, and the counts beside the kind filter need the
   * whole set anyway.
   *
   * The token is sent when there is one, and it is what decides whether a quarantined listing comes
   * back at all — an author looking at their own profile, and the staff, see them; nobody else does.
   *
   * @param userId - Whose work to list
   * @returns Their listings, newest first
   */
  async fetchCreations(userId: string): Promise<ProfileCreation[]> {
    const response = await fetch(
      `${this.apiUrl}/users/${encodeURIComponent(userId)}/worlds?kind=${encodeURIComponent(kindParam('all'))}`,
      { headers: authHeaders() }
    );
    const body = await this.unwrap<{ data: RawCreation[] }>(response, i18n.t(($) => $.shared.services.users.failedLoadTheirCreations));

    return body.data.map((row) => ({
      id: String(row._id ?? row.id ?? ''),
      name: row.name,
      kind: kindOf(row),
      thumbnailFile: row.thumbnail_file ?? null,
      placeholder: row.placeholder === true,
      downloads: Number(row.downloads) || 0,
      commentCount: Number(row.comment_count) || 0,
      likes: likeCountOf(row),
      updatedAt: row.updated_at,
      createdAt: row.created_at,
      // A timestamp on the row is the whole signal; the server has already decided whether this reader
      // may see the row at all.
      quarantined: Boolean(row.quarantined_at),
      moderation: moderationStatus(row),
    }));
  }

  /** Read a JSON body, throwing the server's own wording on a refusal. */
  private async unwrap<T>(response: Response, fallback: string): Promise<T> {
    if (!response.ok) throw await responseError(response, fallback, ['error']);
    const body = await response.json().catch(() => ({}));
    if (!body?.success) {
      // The body is already parsed here, so the details show it re-serialized.
      const { message, details } = failureFromText(response, JSON.stringify(body), fallback, ['error']);
      throw new DetailedError(message, details);
    }

    return body as T;
  }

  /**
   * Start or stop following somebody.
   *
   * @param userId - Whose work to follow
   * @param following - True to follow, false to stop
   * @returns The follow state and their new follower count, so the button and the number move together
   */
  async setFollowing(userId: string, following: boolean): Promise<{ following: boolean; followers: number }> {
    const response = await fetch(`${this.apiUrl}/users/${encodeURIComponent(userId)}/follow`, {
      method: following ? 'PUT' : 'DELETE',
      headers: authHeaders(),
    });

    const body = await this.unwrap<{ data: { following: boolean; followers: number } }>(
      response,
      following ? i18n.t(($) => $.shared.services.users.failedFollowThem) : i18n.t(($) => $.shared.services.users.failedUnfollowThem)
    );

    return body.data;
  }

  /** Who the signed-in reader follows, newest first. Nobody sees anybody else's list. */
  async fetchFollowing(): Promise<FollowedUser[]> {
    const response = await fetch(`${this.apiUrl}/users/me/following`, { headers: authHeaders() });
    const body = await this.unwrap<{ data: FollowedUser[] }>(response, i18n.t(($) => $.shared.services.users.failedLoadWhoYouFollow));

    return body.data;
  }

  /**
   * The notification feed.
   *
   * Reading it marks it read — the feed *is* the notification, so there is nothing else that could
   * clear it. The `unread` it answers with is what was new at the moment it opened.
   *
   * @returns The feed rows and how many of them were new
   */
  async fetchNotifications(): Promise<{ items: FeedItem[]; unread: number }> {
    const response = await fetch(`${this.apiUrl}/users/me/notifications`, { headers: authHeaders() });
    const body = await this.unwrap<{ data: FeedItem[]; unread: number }>(response, i18n.t(($) => $.shared.services.users.failedLoadYourNotifications));

    return { items: body.data, unread: body.unread };
  }

  /** How much of the feed is new, for the badge. Zero for a signed-out reader. */
  async fetchNotificationCount(): Promise<number> {
    if (!AuthService.token) return 0;

    const response = await fetch(`${this.apiUrl}/users/me/notifications/unread-count`, {
      headers: authHeaders(),
    });
    if (!response.ok) return 0;

    const body = await response.json().catch(() => ({}));

    return Number(body?.unread) || 0;
  }

  /**
   * What one account has liked, newest first. Staff only.
   *
   * The count comes back beside the rows, which the server caps: an account with more likes than the
   * cap is exactly the one worth looking at, so the number has to be the real one.
   *
   * @param userId - Whose likes to list
   * @returns The full count, and as many liked listings as the server will send
   */
  async fetchLikesGiven(userId: string): Promise<{ total: number; rows: LikeGiven[] }> {
    const response = await fetch(`${this.apiUrl}/users/${encodeURIComponent(userId)}/likes`, {
      headers: authHeaders(),
    });
    const body = await this.unwrap<{ data: { total?: number; rows?: LikeGiven[] } }>(
      response,
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): account moderation
      'Failed to load what they liked'
    );

    return { total: Number(body.data?.total) || 0, rows: body.data?.rows ?? [] };
  }

  /**
   * Which other accounts have acted from one of this account's network addresses. Staff only.
   *
   * Asked for one row at a time, never for a table of them: reading it is written to the audit log, and
   * opening Manage Users would otherwise file a look at every account on the page.
   *
   * @param userId - Whose links to read
   * @returns The linked accounts, the newest match first
   */
  async fetchLinkedAccounts(userId: string): Promise<LinkedAccount[]> {
    const response = await fetch(`${this.apiUrl}/users/${encodeURIComponent(userId)}/linked`, {
      headers: authHeaders(),
    });
    const body = await this.unwrap<{ data: { accounts?: LinkedAccount[] } }>(
      response,
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): account moderation
      'Failed to load their linked accounts'
    );

    return body.data?.accounts ?? [];
  }

  /**
   * Take back every like one account has given. Staff only.
   *
   * One action rather than a row at a time: the reason to reach for it is a throwaway account whose
   * whole footprint is the problem, and removing forty likes by hand is how half of them get left.
   *
   * @param userId - Whose likes to clear
   * @returns How many were removed
   */
  async clearLikesGiven(userId: string): Promise<number> {
    const response = await fetch(`${this.apiUrl}/users/${encodeURIComponent(userId)}/likes`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const body = await this.unwrap<{ data: { removed?: number } }>(
      response,
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): account moderation
      'Failed to clear their likes'
    );

    return Number(body.data?.removed) || 0;
  }

  /**
   * Pause new accounts, feedback and reports from the networks one account used in the last week. Staff only.
   *
   * @param userId - The account whose addresses to pause
   * @param days - How long the pause lasts
   * @returns The pause now in place
   */
  async pauseAddresses(userId: string, days: number): Promise<AddressPause> {
    const response = await fetch(`${this.apiUrl}/users/${encodeURIComponent(userId)}/address-block`, {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify({ days }),
    });
    // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): account moderation
    const body = await this.unwrap<{ data: AddressPause }>(response, 'Failed to pause their addresses');

    return body.data;
  }

  /**
   * End every address pause placed from one account. Staff only.
   *
   * @param userId - The account
   * @returns The pause after ending it, with a zero count
   */
  async endAddressPause(userId: string): Promise<AddressPause> {
    const response = await fetch(`${this.apiUrl}/users/${encodeURIComponent(userId)}/address-block`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): account moderation
    const body = await this.unwrap<{ data: AddressPause }>(response, 'Failed to end the address pause');

    return body.data;
  }

  /**
   * Every active address pause, including those whose account was erased. Staff only.
   *
   * @returns The pauses, latest end first
   */
  async fetchActivePauses(): Promise<ActivePause[]> {
    const response = await fetch(`${this.apiUrl}/address-pauses`, { headers: authHeaders() });
    // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): account moderation
    const body = await this.unwrap<{ data: ActivePause[] }>(response, 'Failed to load the paused networks');

    return body.data ?? [];
  }

  /**
   * End one address pause by its id. Staff only.
   *
   * @param pauseId - The pause
   */
  async endPauseById(pauseId: string): Promise<void> {
    const response = await fetch(`${this.apiUrl}/address-pauses/${encodeURIComponent(pauseId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): account moderation
    await this.unwrap(response, 'Failed to end the pause');
  }
}

export default new UserService();
