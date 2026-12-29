import { useLayoutEffect, useRef, useState } from 'react';
import type { SliceStore } from '@/lib/sliceStore';

/**
 * One slice of `store`, through a setState bridge: a write schedules its render and never forces a sync one. It sets
 * state only when the slice differs from the last value it scheduled, so an unrelated write renders nothing.
 */
export function useStoreSlice<S extends object, K extends keyof S>(store: SliceStore<S> | null, key: K): S[K] | undefined {
  const [held, setHeld] = useState(() => ({ store, key, value: store?.get(key) }));
  const scheduled = useRef(held);
  // A changed store or key reads its own value in this render, with no second one.
  if (scheduled.current.store !== store || scheduled.current.key !== key) scheduled.current = { store, key, value: store?.get(key) };
  useLayoutEffect(() => {
    if (!store) return;
    const read = () => {
      const next = store.get(key);
      if (Object.is(next, scheduled.current.value)) return;
      scheduled.current = { store, key, value: next };
      setHeld(scheduled.current);
    };
    // A child's mount effect may have written before this subscribed.
    read();
    return store.subscribe(read);
  }, [store, key]);
  return scheduled.current.value;
}

/** Several slices as one array, with one identity while each slice is equal. `keys` must be a constant. */
export function useStoreSlices<S extends object, K extends keyof S>(store: SliceStore<S>, keys: readonly K[]): readonly S[K][] {
  const [held, setHeld] = useState(() => keys.map((key) => store.get(key)));
  const scheduled = useRef(held);
  useLayoutEffect(() => {
    const read = () => {
      const next = keys.map((key) => store.get(key));
      if (next.every((value, i) => Object.is(value, scheduled.current[i]))) return;
      scheduled.current = next;
      setHeld(next);
    };
    read();
    return store.subscribe(read);
  }, [store, keys]);
  return held;
}
