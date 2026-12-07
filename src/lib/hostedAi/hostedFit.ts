import { CHARS_PER_TOKEN } from '@/lib/memoryUtils';
import type { OverWindow } from './hostedPromptCount';

/** Rebuilds a pass's trimmable part smaller until the request fits; null when nothing is left to trim. */
export type FitCallback<T> = (over: OverWindow) => T | null;

/**
 * A fit callback over a builder that takes a budget. Each call cuts the budget below the last build by at
 * least the overage, and returns null once a rebuild holds no less than the build before it.
 *
 * @param rebuild - Builds the trimmable part within `budget`.
 * @param size - What a build holds, in the budget's unit.
 * @param built - The build the request was sent with first.
 * @param charsPerUnit - Characters per unit of the budget: 1 for a budget in characters.
 */
export function budgetFit<T>(rebuild: (budget: number) => T, size: (built: T) => number, built: T, charsPerUnit = CHARS_PER_TOKEN): FitCallback<T> {
  let current = built;
  return (over) => {
    const used = size(current);
    const overChars = (over.estimate - over.window) * over.ratio;
    const cut = Math.max(1, Math.ceil(overChars / charsPerUnit));
    if (used === 0) return null;
    const next = rebuild(Math.max(0, used - cut));
    if (size(next) >= used) return null;
    current = next;
    return current;
  };
}
