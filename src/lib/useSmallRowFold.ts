import { useState } from 'react';

/** A row under this share of its list's total is small. */
export const SMALL_SHARE = 0.01;

/**
 * Splits a list's small rows from the rest, so a long tail never buries the rows that matter.
 *
 * One small row alone is not worth a fold, and a list with only small rows stays whole.
 */
export function useSmallRowFold<Row>(rows: readonly Row[], shareOf: (row: Row) => number) {
  const [folded, setFolded] = useState(true);
  const small = rows.filter((row) => shareOf(row) < SMALL_SHARE);
  const canFold = small.length > 1 && small.length < rows.length;
  const hides = canFold && folded;
  return {
    canFold,
    folded,
    toggle: () => setFolded((value) => !value),
    shown: hides ? rows.filter((row) => shareOf(row) >= SMALL_SHARE) : rows,
    hidden: hides ? small : [],
  };
}
