import { useLayoutEffect, useState } from 'react';
import type { PlaythroughState, PlaythroughStore } from '@/lib/playthroughState';

/** One slice of `store`, through a setState bridge: a write schedules its render and never forces a sync one. */
export function useStoreSlice<K extends keyof PlaythroughState>(store: PlaythroughStore | null, key: K): PlaythroughState[K] | undefined {
  const [value, setValue] = useState(() => store?.get(key));
  useLayoutEffect(() => {
    if (!store) return;
    const read = () => setValue(() => store.get(key));
    // A child's mount effect may have written before this subscribed.
    read();
    return store.subscribe(read);
  }, [store, key]);
  return value;
}
