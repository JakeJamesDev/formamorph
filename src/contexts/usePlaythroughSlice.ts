import { useLayoutEffect, useState } from 'react';
import { usePlaythroughStore } from '@/contexts/GameplayContext';
import type { PlaythroughState } from '@/lib/playthroughState';

/** One Playthrough Store slice; re-renders only when that slice changes. Writes go through the store's setters. */
export function usePlaythroughSlice<K extends keyof PlaythroughState>(key: K): PlaythroughState[K] {
  const store = usePlaythroughStore();
  const [value, setValue] = useState(() => store.get(key));
  // A setState bridge, as in the provider: a write schedules its render and never forces a sync one.
  useLayoutEffect(() => {
    const read = () => setValue(() => store.get(key));
    // A child's mount effect may have written before this subscribed.
    read();
    return store.subscribe(read);
  }, [store, key]);
  return value;
}
