import type { CatalogKind } from '@/lib/catalogKinds';
import type { LikeCount } from '@/lib/likeCount';
import type { ModerationStatus } from '@/lib/listingModeration';
import type { SupporterFlair } from './supporter';

/**
 * The public face of an account: what a stranger sees when they click a name.
 *
 * Deliberately narrow. The email, the status and the account type belong to the admin table; this is
 * the subset the server will hand to anybody, signed in or not.
 */
export interface PublicProfile {
  id: string;
  username: string;
  /** Their profile image, or null when they have none. Root-relative; see `serverAssetSrc`. */
  avatarUrl: string | null;
  /** When the account was created, as a server timestamp — see `lib/serverDate`. */
  createdAt: string;
  /** Their staff role, or null for an ordinary account. Public: being on the team is not a private fact. */
  role?: string | null;
  /** Their Supporter Flair, or null for none. Absent from a server that predates it. */
  supporter?: SupporterFlair | null;
  /** How many accounts follow them. Public; who they are is not. */
  followers: number;
  /**
   * What their published work has earned, across every kind.
   *
   * Counted over the catalog: their quarantined work is listed to them below with its own numbers, and
   * sits out of these until it is back in the catalog. The server leaves out contest likes hidden from
   * this reader, so the author and staff get a larger total than the public.
   */
  likes: number;
  downloads: number;
  /**
   * Whether the signed-in reader follows them.
   *
   * Absent rather than false for a signed-out visitor: somebody with no account has not decided against
   * following anybody, and the button should be missing rather than offering to follow.
   */
  following?: boolean;
}

/**
 * One published listing, as somebody's profile lists it.
 *
 * A narrow read of the catalog row rather than the row itself: the profile shows a name, a picture and
 * two numbers, and carrying the description, tags and author of every listing to fill a popup list would
 * send far more than it draws.
 */
export interface ProfileCreation {
  id: string;
  name: string;
  kind: CatalogKind;
  /** The stored thumbnail's filename, or null when it has none. Cached by name; see `CachedThumbnail`. */
  thumbnailFile: string | null;
  /** Whether the thumbnail is the server's stand-in, which Morph art replaces. */
  placeholder: boolean;
  downloads: number;
  commentCount: number;
  /** What its like count shows to this reader. Never a control here — the profile lists work rather than rates it. */
  likes: LikeCount;
  /** When it last changed, as a server timestamp. The list is newest-first by this, and the thumbnail cache keys on it. */
  updatedAt: string;
  /** When it was published, as a server timestamp. */
  createdAt: string;
  /**
   * Whether it is currently hidden from the catalog.
   *
   * Only ever true for a reader who may see it anyway — its own author, or the staff. Everybody else is
   * not shown the listing at all, rather than shown it marked.
   */
  quarantined: boolean;
  /** Where it stands in review. `live` for a player and on a server without review. */
  moderation: ModerationStatus;
}

/** Somebody the reader follows, as the manage list shows them. */
export interface FollowedUser {
  id: string;
  username: string;
  avatarUrl: string | null;
  /** Their staff role, or null for an ordinary account. */
  role?: string | null;
  /** Their Supporter Flair, or null for none. Absent from a server that predates it. */
  supporter?: SupporterFlair | null;
  /** When the follow started — also the point the feed counts from. */
  followedAt: string;
}

/** What happened to a listing, from a follower's point of view. */
export type FeedEvent = 'published' | 'updated';

/** One row of the notification feed: a listing somebody you follow has published or revised. */
export interface FeedItem {
  id: string;
  name: string;
  kind: string;
  event: FeedEvent;
  /** When it last changed, as a server timestamp. */
  at: string;
  author: {
    id: string;
    username: string;
    avatarUrl: string | null;
    /** Their staff role, or null for an ordinary account. */
    role?: string | null;
    /** Their Supporter Flair, or null for none. Absent from a server that predates it. */
    supporter?: SupporterFlair | null;
  };
}

/**
 * One account that liked a listing, as the likers list shows it.
 *
 * Staff-only: the room sees a count, and who is behind it is the moderation surface's business alone.
 * Carries the signup and the like together so the list can say how old the account was at the moment —
 * a cluster of accounts made minutes before they liked is the whole thing this list exists to find.
 */
export interface LikerRow {
  id: string;
  username: string;
  /** Their profile image, or null when they have none. Root-relative; see `serverAssetSrc`. */
  avatarUrl: string | null;
  /** Their account status, in the same words the user table's pill uses. */
  status: string | null;
  /** When the account was created, as a server timestamp — see `lib/serverDate`. */
  createdAt: string;
  /** When they liked, as a server timestamp. The list is newest-first by this. */
  likedAt: string;
  /**
   * When a Claim moved this like onto the account, or null when it was given as an account.
   *
   * `likedAt` stays the first press either way, so the pair reads as "liked then, arrived here later".
   */
  claimedAt?: string | null;
  /** The gap between the two, as the server counted it. Absent on a server that predates the field. */
  accountAgeAtLikeSeconds?: number;
  /**
   * Their staff role, when the server sends one.
   *
   * Absent today, so the client cannot mirror the staff ladder on a staff liker and the server's refusal
   * is what the reader sees instead. A one-line server follow-up closes that; until then a row with no
   * role is treated as an ordinary account.
   */
  role?: string | null;
}

/**
 * One liker with the Signals behind their like read across, as the audit shows them.
 *
 * The plain row already says how old the account was when it liked. These two fields say the other half:
 * whether this account acted from the same address as other likers, and whether it acted from the
 * author's. Evidence for a person to weigh — a household shares an address too.
 */
export interface LikerAuditRow extends LikerRow {
  /**
   * Which set of likers sharing an address this one belongs to, or null when it shares with nobody.
   *
   * A number rather than a name, and only meaningful within one response: it says which rows go
   * together, not which group this is across listings or across reads.
   */
  groupId: number | null;
  /** Whether this account acted from an address the listing's author also acted from. */
  linkedToAuthor: boolean;
  /** The kind of network the like came from, or null when none matched or the sweep blanked it. */
  networkKind?: NetworkKind | null;
}

/** The kinds of network the server flags a like for. */
export type NetworkKind = 'vpn' | 'hosting' | 'tor';

/** Why a listing carries a Likes Marker. Fixed order: Burst, then flagged share. */
export type LikesMarkerReason = 'burst' | 'flagged_share';

/** One run of many different likers inside a short window. */
export interface LikeBurst {
  /** When the first like of the run was given, as a server timestamp. */
  startedAt: string;
  /** How many different likers the run holds. */
  size: number;
}

/** What the audit says about a listing's likes in the last 90 days. */
export interface LikesSummary {
  windowDays: number;
  /** Likes in the window whose kind is VPN, hosting or Tor. */
  flagged: number;
  /** All likes in the window. */
  total: number;
  /** Flagged over total, or null when there are no likes in the window. */
  share: number | null;
  bursts: LikeBurst[];
  reasons: LikesMarkerReason[];
}

/**
 * One Anonymous Like on a listing, as the audit shows it.
 *
 * There is no account behind one, so the address it came from is the only thing that can tie it to
 * anything else on the screen. It sits in the same groups the accounts do and reads as a row with no
 * name: a time, the browser family, and whatever the grouping made of it.
 */
export interface AnonymousLikeRow {
  /** When the like was given, as a server timestamp. The list is newest-first by this. */
  likedAt: string;
  /** Which browser family it came from, in the same words the linked-moments list uses. */
  browserFamily: string | null;
  /** Which shared-address group it belongs to, on the same numbering the account rows use. */
  groupId: number | null;
  /** Whether it came from an address the listing's author also acted from. */
  linkedToAuthor: boolean;
  /**
   * What the removal names this row's address by: a digest the server can turn back into one address
   * on this listing alone. Null once the retention sweep has emptied the hash, which leaves the row
   * with nothing to remove it by on its own.
   */
  addressKey: string | null;
  /** The kind of network it came from, or null when none matched or the sweep blanked it. */
  networkKind?: NetworkKind | null;
}

/** What either Anonymous Like removal answers with: what went, and the two numbers the screen shows. */
export interface AnonymousLikesRemoved {
  /** How many rows went. Zero means another moderator got there first. */
  removed: number;
  /** The listing's summed like count after the removal. */
  likes: number;
  /** How many Anonymous Likes the listing has left. */
  anonymous: number;
}

/** One listing an account has liked, as the profile's Likes tab lists it. Staff-only, like `LikerRow`. */
export interface LikeGiven {
  id: string;
  name: string;
  authorId: string | null;
  authorUsername: string | null;
  /** Whether the listing is currently hidden from the catalog. A like on a hidden listing still counts. */
  quarantined: boolean;
  /** When they liked, as a server timestamp. The list is newest-first by this. */
  likedAt: string;
}

/** An account as the admin Users table and the status route report it. An API read shape. */
export interface AdminUser {
  id: string;
  username: string;
  status: string | null;
  accountType: string;
  /** When a timed suspension ends, as a server timestamp. Null for a suspension with no end, and for any
   *  account that is not suspended. */
  suspendedUntil: string | null;
}

/** One recorded moment behind a link: what an account did, when, and from which browser family. */
export interface LinkedMoment {
  /** `signup`, `login`, `like`, `publish`, `comment` or `follow`. */
  event: string;
  /** When it happened, as a server timestamp — see `lib/serverDate`. */
  at: string;
  /** The coarse `Browser/OS` the request arrived with, or `Other/Other`. */
  browserFamily: string;
}

/** A staff pause on new accounts, feedback and reports from the networks one account used recently. */
export interface AddressPause {
  /** How many networks are paused. Zero when there is no active pause. */
  count: number;
  /** When the pause ends, or null when there is none. */
  expiresAt: string | null;
}

/** One active pause in the staff list. A null source is an account that was erased. */
export interface ActivePause {
  id: string;
  sourceUserId: string | null;
  sourceUsername: string | null;
  count: number;
  createdAt: string;
  expiresAt: string;
}

/** Another account that acted from one of a subject's network addresses, with both sides of the link.
 *  Staff-only, and evidence for a person rather than a verdict — nothing acts on it. */
export interface LinkedAccount {
  id: string;
  username: string;
  /** Their account status, in the same words the user table's pill uses. */
  status: string | null;
  /** When the account was created, as a server timestamp — see `lib/serverDate`. */
  createdAt: string;
  /** What they did from the shared address, newest first. Capped by the server. */
  events: LinkedMoment[];
  /** How many moments are on their side in all, so a capped list can say what it left out. */
  eventsTotal: number;
  /** What the subject did from the same address, newest first. Capped the same way. */
  subjectEvents: LinkedMoment[];
  /** How many moments are on the subject's side in all. */
  subjectEventsTotal: number;
}
