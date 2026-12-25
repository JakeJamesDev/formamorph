import { useEffect, useState } from 'react';

/** How long a dialog answered by a click keeps the next controls away, so the second click of a double click never lands on them. */
export const DOUBLE_CLICK_GUARD_MS = 700;

/** `active`, held true for `ms` after it ends. */
export function useLingering(active: boolean, ms: number): boolean {
  const [held, setHeld] = useState(active);
  // Set during render, so there is no frame between the end of `active` and the hold.
  if (active && !held) setHeld(true);
  useEffect(() => {
    if (active || !held) return;
    const timer = setTimeout(() => setHeld(false), ms);
    return () => clearTimeout(timer);
  }, [active, held, ms]);
  return active || held;
}
