import { useCallback, useEffect, useRef, type MouseEvent } from 'react';
import { DOUBLE_CLICK_GUARD_MS } from './useLingering';

/** An `onClickCapture` that drops clicks just after the mount, so the second click of a double click answers nothing. */
export function useClickGuard(): (event: MouseEvent) => void {
  const openedAt = useRef(0);
  useEffect(() => { openedAt.current = performance.now(); }, []);
  return useCallback((event: MouseEvent) => {
    if (performance.now() - openedAt.current >= DOUBLE_CLICK_GUARD_MS) return;
    event.preventDefault();
    event.stopPropagation();
  }, []);
}
