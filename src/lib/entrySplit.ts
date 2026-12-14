/**
 * How a limit divides between the newest entries and the ones most relevant to the action. The stored value is
 * a share from 0, all newest, to 1, as many relevant ones as the limit allows. A new limit keeps the share.
 */

export type EntryKind = 'memories' | 'diaryEntries';

/** The entries of a limit that the share never takes. The opening memory has its own place, before the newest. */
const PROTECTED: Record<EntryKind, { opening: number; newest: number }> = {
  memories: { opening: 1, newest: 2 },
  diaryEntries: { opening: 0, newest: 1 },
};

/** The counts a limit sends. `newest` leaves out the story's opening memory. */
export interface EntrySplit {
  newest: number;
  relevant: number;
}

/** A stored share in its range. */
export const clampShare = (share: number): number => Math.min(1, Math.max(0, share));

/** The most relevant entries a limit can hold. 0 leaves the share nothing to divide. */
export function highestRelevant(kind: EntryKind, limit: number): number {
  const { opening, newest } = PROTECTED[kind];
  return Math.max(0, limit - opening - newest);
}

/** An exact half goes to the newest. The margin keeps a half exact after a division such as 9/14 × 21. */
const roundHalfDown = (value: number): number => Math.max(0, Math.ceil(value - 0.5 - 1e-9));

export function splitLimit(kind: EntryKind, limit: number, share: number): EntrySplit {
  const relevant = roundHalfDown(share * highestRelevant(kind, limit));
  return { newest: Math.max(0, limit - PROTECTED[kind].opening - relevant), relevant };
}
