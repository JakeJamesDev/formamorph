import type { LikesMarkerReason } from '@/types';

interface MarkedLike {
  likes_marker?: unknown;
}

const reasonOrder: readonly LikesMarkerReason[] = ['burst', 'flagged_share'];

/** What each reason reads as, on the marker and in the audit. */
/* eslint-disable no-restricted-syntax -- staff-only text (Q9): the likes marker shows only on a staff row and in the staff audit */
const LIKES_MARKER_LABELS: Record<LikesMarkerReason, string> = {
  burst: 'Burst of Likes',
  flagged_share: 'Many Flagged Likes',
};
/* eslint-enable no-restricted-syntax */

/** The reasons a staff row carries, in the server's fixed order. Empty for a player's row or an unmarked one. */
export function likesMarkerOf(listing: MarkedLike | null | undefined): LikesMarkerReason[] {
  const raw = listing?.likes_marker;
  if (!Array.isArray(raw)) return [];

  return reasonOrder.filter((reason) => raw.includes(reason));
}

/** Whether the row carries at least one reason. */
export const isLikesMarked = (listing: MarkedLike | null | undefined): boolean => likesMarkerOf(listing).length > 0;

/** "Burst of Likes", "Many Flagged Likes" or "Burst of Likes and Many Flagged Likes". */
export const describeLikesMarker = (reasons: readonly LikesMarkerReason[]): string =>
  // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): the likes marker shows only on a staff row and in the staff audit
  reasons.map((reason) => LIKES_MARKER_LABELS[reason]).join(' and ');
