/**
 * How a limit divides between the newest entries and the ones most relevant to the action. The stored value is
 * a share from 0, all newest, to 1, as many relevant ones as the limit allows. A new limit keeps the share.
 */

export type EntryKind = 'memories' | 'diaryEntries';

/** The entries of a limit that the share never takes. The opening memory has its own place, before the newest. */
export const PROTECTED: Record<EntryKind, { opening: number; newest: number }> = {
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

/**
 * The order in which `count` memories are kept, as chronological positions. Its first n positions are the set for a
 * total of n: the opening, the newest two, and n - 3 that the share splits between the next newest and the most
 * relevant of the rest. A total under three drops the oldest first. Without `scoreAt`, the newest take every place.
 * `pinned` positions follow the opening, newest first, so the oldest pins leave before it; the share divides only
 * the places they leave.
 */
export function memoryKeepOrder(
  count: number, share: number, scoreAt: ((position: number) => number) | null, pinned: ReadonlySet<number> = new Set(),
): number[] {
  const { opening, newest } = PROTECTED.memories;
  const newestOnly = Math.min(newest, count);
  const order = Array.from({ length: newestOnly }, (_, i) => count - 1 - i);
  for (let i = opening - 1; i >= 0 && order.length < count; i--) order.push(i);
  const protectedCount = order.length;
  for (let i = count - 1; i >= 0; i--) if (pinned.has(i) && !order.includes(i)) order.push(i);
  const pinPlaces = order.length - protectedCount;
  const taken = new Set(order);
  const middle = Array.from({ length: count }, (_, i) => count - 1 - i).filter((i) => !taken.has(i));
  // A stable sort, so the newer of two equal scores comes first.
  const scores = scoreAt && new Map(middle.map((i) => [i, scoreAt(i)]));
  const ranked = scores ? [...middle].sort((a, b) => scores.get(b)! - scores.get(a)!) : middle;
  let nextNewest = 0;
  let nextRanked = 0;
  let relevant = 0;
  const takeRanked = () => {
    while (taken.has(ranked[nextRanked])) nextRanked++;
    taken.add(ranked[nextRanked]);
    order.push(ranked[nextRanked]);
  };
  while (order.length < count) {
    const split = scores ? splitLimit('memories', order.length + 1 - pinPlaces, share).relevant : 0;
    if (split > relevant) {
      relevant = split;
      takeRanked();
      continue;
    }
    const position = middle[nextNewest++];
    // A memory that relevance already took becomes one of the newest, and its place goes to the next most relevant.
    if (taken.has(position)) takeRanked();
    else {
      taken.add(position);
      order.push(position);
    }
  }
  return order;
}
