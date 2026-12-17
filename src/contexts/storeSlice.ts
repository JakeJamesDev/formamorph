import { useLayoutEffect, useRef, useState } from 'react';import type { SliceStore } from '@/lib/sliceStore';

/**
 * One slice of `store`, through a setState bridge: a write schedules its render and never forces a sync one. It sets
 * state only when the slice differs from the last value it scheduled, so an unrelated write renders nothing.
 */
export function useStoreSlice<S extends object, K extends keyof S>(store: SliceStore<S> | null, key: K): S[K] | undefined {
  const [value, setValue] = useState(() => store?.get(key));
  const scheduled = useRef(value);
  useLayoutEffect(() => {
    if (!store) return;
    const read = () => {
      const next = store.get(key);
      if (Object.is(next, scheduled.current)) return;
      scheduled.current = next;
      setValue(() => next);
    };
    // A child's mount effect may have written before this subscribed.
    read();
    return store.subscribe(read);
  }, [store, key]);
  return value;
}
