import { useEffect, useMemo, useRef, useState } from 'react';
import type { TokenValues } from '@/lib/promptValues';

/** `read`'s values while `live`, rebuilt on each `subscribe` call and kept as the same object while they stay equal. */
export function useLivePreviewValues(
  read: (() => TokenValues) | undefined, subscribe: ((listener: () => void) => () => void) | undefined, live: boolean,
): TokenValues | undefined {
  const [tick, setTick] = useState(0);
  const last = useRef<TokenValues | undefined>(undefined);
  useEffect(() => (read && subscribe && live ? subscribe(() => setTick((n) => n + 1)) : undefined), [read, subscribe, live]);
  // Read in the render that turns `live` on, so the first frame holds current values.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `tick` is the signal to read again
  return useMemo(() => {
    if (!read || !live) return undefined;
    const next = read();
    if (last.current && sameTokenValues(last.current, next)) return last.current;
    last.current = next;
    return next;
  }, [read, live, tick]);
}

const sameTokenValues = (a: TokenValues, b: TokenValues): boolean => {
  if (a === b) return true;
  // A lookup renders on demand, so two of them are never known equal.
  if (typeof a === 'function' || typeof b === 'function') return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};
