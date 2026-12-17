import { useLayoutEffect, useState } from 'react';
import { usePlaythroughStore, usePlaythroughStoreOptional } from '@/contexts/GameplayContext';
import type { PlaythroughState, PlaythroughStore } from '@/lib/playthroughState';

/** One Playthrough Store slice; re-renders only when that slice changes. Writes go through the store's setters. */
export function usePlaythroughSlice<K extends keyof PlaythroughState>(key: K): PlaythroughState[K] {
  return useStoreSlice(usePlaythroughStore(), key) as PlaythroughState[K];
}

/** As `usePlaythroughSlice`, but undefined outside a game. */
export function usePlaythroughSliceOptional<K extends keyof PlaythroughState>(key: K): PlaythroughState[K] | undefined {
  return useStoreSlice(usePlaythroughStoreOptional(), key);
}

function useStoreSlice<K extends keyof PlaythroughState>(store: PlaythroughStore | null, key: K): PlaythroughState[K] | undefined {
  const [value, setValue] = useState(() => store?.get(key));
  // A setState bridge, as in the provider: a write schedules its render and never forces a sync one.
  useLayoutEffect(() => {
    if (!store) return;
    const read = () => setValue(() => store.get(key));
    // A child's mount effect may have written before this subscribed.
    read();
    return store.subscribe(read);
  }, [store, key]);
  return value;
}
