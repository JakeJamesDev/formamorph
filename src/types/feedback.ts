import type {
  BUG_CATEGORIES,
  BUG_STATUSES,
  FEEDBACK_TYPES,
  QUESTION_CATEGORIES,
  QUESTION_STATUSES,
  SUGGESTION_CATEGORIES,
  SUGGESTION_STATUSES,
} from '@/lib/feedbackLists';
import type { SupporterFlair } from './supporter';

export type FeedbackType = (typeof FEEDBACK_TYPES)[number];
export type BugCategory = (typeof BUG_CATEGORIES)[number];
export type SuggestionCategory = (typeof SUGGESTION_CATEGORIES)[number];
export type QuestionCategory = (typeof QUESTION_CATEGORIES)[number];
export type FeedbackCategory = BugCategory | SuggestionCategory | QuestionCategory;
export type BugStatus = (typeof BUG_STATUSES)[number];
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];
export type QuestionStatus = (typeof QUESTION_STATUSES)[number];
export type FeedbackStatus = BugStatus | SuggestionStatus | QuestionStatus;

/** What the client reports about itself, shown to the reporter before it is sent. Bugs only. */
export interface BugDiagnostics {
  /** `APP_VERSION` at the time of filing. */
  version?: string;
  /** `desktop` for the Electron shell, `browser` otherwise. */
  platform?: string;
  /** OS and browser as the user agent reports them. */
  system?: string;
}

export interface FeedbackReporter {
  id: string | null;
  username: string | null;
  /** Their profile image, or null when they have none. Root-relative; see `serverAssetSrc`. */
  avatarUrl?: string | null;
  /**
   * Their staff role when they filed it, or null for an ordinary account.
   *
   * A snapshot, like a reply's — a thread is a record of who said something at a moment, so being
   * promoted or demoted later never restyles a report already sent.
   */
  role?: string | null;
  /** Their Supporter Flair, or null for none. Absent from a server that predates it. */
  supporter?: SupporterFlair | null;
}

/** An account the `@` suggestions offer. */
export interface FeedbackUserSuggestion {
  id: string;
  username: string;
  /** Root-relative, or null for none; see `serverAssetSrc`. */
  avatarUrl: string | null;
  role: string | null;
  supporter?: SupporterFlair | null;
  /** Whether they filed or replied to the thread being written in. */
  participant: boolean;
}

/** A thread the `#` suggestions offer. */
export interface FeedbackThreadSuggestion {
  number: number;
  title: string;
  type: FeedbackType;
  status: FeedbackStatus;
}

/** A link target the reader cannot see, or that does not exist. Carries nothing but the typed ref. */
export interface UnavailableLinkTarget {
  kind: 'thread' | 'user' | 'listing';
  ref: string;
  available: false;
}

/** A thread a link points at, as this reader may know it. */
export interface ThreadLinkTarget {
  kind: 'thread';
  /** The thread number as typed. */
  ref: string;
  available: true;
  number: number;
  title: string;
  type: FeedbackType;
  status: FeedbackStatus;
}

/** A publicly visible community listing a pasted URL points at. */
export interface ListingLinkTarget {
  kind: 'listing';
  /** `<kind>/<id>`. */
  ref: string;
  available: true;
  listingKind: string;
  id: string;
  title: string;
  /** Root-relative; see `serverAssetSrc`. */
  thumbnailUrl: string;
}

/** An account a mention points at. */
export interface UserLinkTarget {
  kind: 'user';
  /** The lower-cased username. */
  ref: string;
  available: true;
  id: string;
  /** As the account spells it. */
  username: string;
  /** Root-relative, or null for none; see `serverAssetSrc`. */
  avatarUrl: string | null;
}

/** One resolved link of a post. The client matches a link to its target by kind and ref. */
export type FeedbackLinkTarget = ThreadLinkTarget | ListingLinkTarget | UserLinkTarget | UnavailableLinkTarget;

/** One piece of feedback — a bug report, a suggestion or a question — as any reader of it sees it. */
export interface FeedbackThread {
  id: string;
  /** The short number from the sequence every type shares; its address on the website. */
  number: number;
  type: FeedbackType;
  title: string;
  category: FeedbackCategory;
  body: string;
  status: FeedbackStatus;
  reporter: FeedbackReporter;
  /** Always empty on a suggestion or question: none is collected. */
  diagnostics: BugDiagnostics;
  /** Whether an admin has closed it to further replies. */
  locked: boolean;
  /** Set once it has been rewritten, so the thread can say "edited" beside the date. */
  editedAt?: string | null;
  /** Votable boards only; a bug is never voted for. */
  votes: number;
  /** Whether the vote count includes this reader's. */
  voted: boolean;
  /** Replies on it, every branch. Absent from a server that predates it. */
  commentCount?: number;
  createdAt: string;
  updatedAt: string;
  /** Whether this reader has a comment on it they haven't seen. */
  unread: boolean;
  /** The reply marked as the answer, copied from the thread. Questions only; null for none. */
  acceptedAnswer?: FeedbackComment | null;
  /** The resolved links of `body`, for this reader. Absent from a server that predates them. */
  targets?: FeedbackLinkTarget[];
}

export interface FeedbackComment {
  id: string;
  body: string;
  createdAt: string;
  /** Set once its author has rewritten it; null otherwise. */
  editedAt: string | null;
  author: {
    id: string | null;
    username: string | null;
    /** Their profile image, or null when they have none. Root-relative; see `serverAssetSrc`. */
    avatarUrl?: string | null;
    /**
     * What they were when they wrote it, which is what the badge says. Null for an ordinary reply.
     *
     * A snapshot rather than a live lookup, so a later promotion or demotion cannot rewrite the
     * signature on replies somebody has already read.
     */
    role?: string | null;
    /** Their Supporter Flair, or null for none. Absent from a server that predates it. */
    supporter?: SupporterFlair | null;
  };
  /** The resolved links of `body`, for this reader. Absent from a server that predates them. */
  targets?: FeedbackLinkTarget[];
}

/** A thread with its comments, as the detail view holds it. */
export interface FeedbackDetail {
  thread: FeedbackThread;
  comments: FeedbackComment[];
}

/** The fields somebody fills in to file one. */
export interface FeedbackDraft {
  type: FeedbackType;
  title: string;
  category: FeedbackCategory;
  body: string;
}
