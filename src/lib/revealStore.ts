/** A request on its way to a part of the editor that may mount after it. */

import { useSyncExternalStore } from 'react';

export function revealStore<T extends object>() {
  let pending: T | null = null;
  const listeners = new Set<() => void>();
  const set = (next: T | null) => {
    pending = next;
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };
  const read = () => pending;
  return {
    /** Replaces any request still waiting. Each call is a new object, so a repeat applies again. */
    request: (next: T): void => set({ ...next }),
    /** Drops `shown` once its place has shown it. A newer request stays. */
    settle: (shown: T): void => { if (pending === shown) set(null); },
    clear: (): void => set(null),
    useReveal: (): T | null => useSyncExternalStore(subscribe, read, read),
  };
}
