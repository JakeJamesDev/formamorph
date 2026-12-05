/** A string's text: one `text`, or one text per plural form. */
export type CorrectionEntry = { text: string; forms?: never } | { forms: Record<string, string>; text?: never };

/** A string's review state in a language that is not the source; `missing` has no translation yet. */
export type TranslationState = 'draft' | 'reviewed' | 'needs-review' | 'missing';

/** A language the server holds strings for. English is the source. */
export interface TranslationLanguage {
  language: string;
  source: boolean;
  draft: boolean;
  reviewedShare: number;
}

/** One string of a language as the list shows it. */
export interface TranslationStringRow {
  namespace: string;
  key: string;
  english: CorrectionEntry;
  /** Null when the language has no translation. On the source it equals `english`. */
  current: CorrectionEntry | null;
  /** Null on the source language. */
  state: TranslationState | null;
  /** Pending corrections for the string. */
  pending: number;
}

/** A term list entry the string's English holds. */
export interface TranslationTerm {
  key: string;
  english: string;
  translation: string | null;
}

/** Another person's pending correction. The author and the note stay with reviewers. */
export interface PublicCorrection {
  id: string;
  proposed: CorrectionEntry;
  votes: number;
  mine: boolean;
  voted: boolean;
  olderEnglish: boolean;
  /** The English it was written for, set only when `olderEnglish`. */
  writtenAgainst: CorrectionEntry | null;
  createdAt: string;
}

/** One string with its fixed terms and its pending corrections, most votes first. */
export interface TranslationStringDetail extends TranslationStringRow {
  terms: TranslationTerm[];
  corrections: PublicCorrection[];
  /** The accepted text that comes with the next release. */
  accepted: CorrectionEntry | null;
}

export type CorrectionStatus = 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'closed' | 'shipped';

/** A correction the caller sent. */
export interface OwnCorrection {
  id: string;
  language: string;
  namespace: string;
  key: string;
  proposed: CorrectionEntry;
  note: string | null;
  status: CorrectionStatus;
  /** The reviewer's reason, on a declined correction only. */
  reason: string | null;
  closedReason: 'text-removed' | 'blocked' | null;
  votes: number;
  olderEnglish: boolean;
  writtenAgainst: CorrectionEntry | null;
  createdAt: string;
  decidedAt: string | null;
  shippedRelease: string | null;
  /** The author's text when a reviewer edited it on accept; `proposed` is then the accepted text. */
  editedFrom: CorrectionEntry | null;
}

/** The filters of the strings list. */
export interface TranslationStringQuery {
  state?: TranslationState;
  pending?: boolean;
  q?: string;
  limit?: number;
  offset?: number;
}

/** A correction to send. */
export interface CorrectionDraft {
  language: string;
  namespace: string;
  key: string;
  proposed: CorrectionEntry;
  note?: string;
}

/** A string's namespace and key. */
export interface StringRef {
  namespace: string;
  key: string;
}

/** An account as the review routes name it. */
export interface CorrectionAccount {
  id: string;
  username: string;
}

/** The languages the caller reviews. Staff reviews every language. */
export interface ReviewerRole {
  staff: boolean;
  languages: string[];
}

/** One reviewer of one language. */
export interface ReviewerRow {
  language: string;
  user: CorrectionAccount;
  grantedBy: CorrectionAccount | null;
  grantedAt: string;
}

/** A pending correction as a reviewer reads it: with its author and note. */
export interface ReviewCorrection {
  id: string;
  proposed: CorrectionEntry;
  note: string | null;
  author: CorrectionAccount | null;
  votes: number;
  olderEnglish: boolean;
  writtenAgainst: CorrectionEntry | null;
  createdAt: string;
}

/** One string of a review queue, with its pending corrections, most votes first. */
export interface ReviewQueueItem extends TranslationStringRow {
  /** The total over its pending corrections. */
  votes: number;
  corrections: ReviewCorrection[];
}

/** A correction after a decision. */
export interface DecidedCorrection {
  id: string;
  language: string;
  namespace: string;
  key: string;
  proposed: CorrectionEntry;
  editedFrom: CorrectionEntry | null;
  status: CorrectionStatus;
  reason: string | null;
  author: CorrectionAccount | null;
  decidedBy: CorrectionAccount | null;
  decidedAt: string | null;
  decisionId: string | null;
}

/** One review action and the corrections it changed. Undo takes its id. */
export interface ReviewDecision {
  decisionId: string;
  corrections: DecidedCorrection[];
}

/** What an accept sends: a correction as written, a correction with an edit, or the reviewer's own text. */
export type AcceptBody =
  | { correctionId: string; proposed?: CorrectionEntry; reason?: string }
  | { correctionId?: undefined; proposed: CorrectionEntry; reason?: string };

/** The contributor agreement and the caller's newest acceptance of it. */
export interface ContributorAgreement {
  /** The whole agreement as markdown. */
  body: string;
  version: number;
  bodyHash: string;
  acceptance: { version: number; acceptedAt: string } | null;
}

/** A reviewer's flag on a person in one language. `flaggedBy` is null once the flagger's account is gone. */
export interface TranslationFlag {
  id: string;
  language: string;
  note: string | null;
  flaggedBy: CorrectionAccount | null;
  createdAt: string;
  updatedAt: string;
}

/** Staff's block on a person's right to send text and votes. */
export interface TranslationBlock {
  blockedBy: CorrectionAccount | null;
  blockedAt: string;
}

/** A blocked person as the block list gives them. */
export interface BlockedPerson extends TranslationBlock {
  user: CorrectionAccount;
}

/** A correction as staff reads it on a flagged person, in any status. */
export interface StaffCorrection {
  id: string;
  language: string;
  namespace: string;
  key: string;
  proposed: CorrectionEntry;
  editedFrom: CorrectionEntry | null;
  note: string | null;
  status: CorrectionStatus;
  reason: string | null;
  closedReason: 'text-removed' | 'blocked' | null;
  createdAt: string;
  decidedAt: string | null;
}

/** A flagged person with their flags and corrections, newest first. */
export interface FlaggedPerson {
  user: CorrectionAccount;
  block: TranslationBlock | null;
  flags: TranslationFlag[];
  corrections: StaffCorrection[];
}

/** The names one language's credits list shows. */
export interface CorrectionCredits {
  language: string;
  names: string[];
}
