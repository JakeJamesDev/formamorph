import { useCallback, useEffect, useRef, useState } from 'react';
import { useMountedRef } from './useMountedRef';

/**
 * Hands back a wait that resolves once a render holds every update queued before it. An unmount resolves a
 * pending wait, and a wait asked for after it resolves at once.
 */
export function useLandedWrites(): () => Promise<void> {
  const waits = useRef<(() => void)[]>([]);
  const asked = useRef(0);
  const [rendered, setRendered] = useState(0);
  const mounted = useMountedRef();

  const release = useCallback(() => {
    for (const resolve of waits.current.splice(0)) resolve();
  }, []);
  // A wait asked for after this render queued its own, whose effect releases both.
  useEffect(() => {
    if (rendered === asked.current) release();
  }, [rendered, release]);
  useEffect(() => release, [release]);

  return useCallback(() => new Promise<void>((resolve) => {
    if (!mounted.current) {
      resolve();
      return;
    }
    waits.current.push(resolve);
    asked.current += 1;
    setRendered(asked.current);
  }), [mounted]);
}
