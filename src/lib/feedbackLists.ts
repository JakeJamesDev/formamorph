import type { FeedbackType } from '@/types';

/* eslint-disable no-restricted-syntax -- id lists that define their unions, mirrored from the server's checks */
/** The three branches of the feedback tree. Mirrors the server's `CHECK` constraint. */
export const FEEDBACK_TYPES = ['bug', 'suggestion', 'question'] as const;

/** What a bug report is about. Mirrors the server's per-type `CHECK`. */
export const BUG_CATEGORIES = ['crash', 'ai', 'editor', 'community', 'visuals', 'other'] as const;

/** What a suggestion is about. A separate list: 'crash' is not a thing to suggest. */
export const SUGGESTION_CATEGORIES = ['gameplay', 'writing', 'editor', 'community', 'interface', 'other'] as const;

/** What a question is about: where the asker is stuck. */
export const QUESTION_CATEGORIES = ['gameplay', 'editor', 'setup', 'community', 'account', 'other'] as const;

/** Where a bug sits in triage. Mirrors the server's per-type `CHECK`. */
export const BUG_STATUSES = ['open', 'need_info', 'confirmed', 'pending_release', 'resolved', 'wontfix', 'duplicate'] as const;

/** Where a suggestion sits. A bug is triaged toward a fix; a suggestion is weighed, then committed to
 *  or turned down, so 'confirmed' and 'planned' are different promises. Both branches share
 *  'pending_release': the work is in, but no release has it yet. */
export const SUGGESTION_STATUSES = ['open', 'considering', 'planned', 'pending_release', 'declined', 'done'] as const;

/** Where a question sits. `answered` comes only from accepting a reply, never from the status route. */
export const QUESTION_STATUSES = ['open', 'answered', 'closed'] as const;
/* eslint-enable no-restricted-syntax */

/**
 * Whether a type is a public board: open to replies from anyone signed in, and to votes.
 *
 * @param type - The thread's type
 * @returns True for suggestions and questions
 */
export const isVotableBoard = (type: FeedbackType): boolean => type === 'suggestion' || type === 'question';
