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

/** The whole Playthrough Store state as this render holds it, through the same bridge. */
export function usePlaythroughRenderState(): PlaythroughState {
  const store = usePlaythroughStore();
  const [state, setState] = useState(store.getSnapshot);
  useLayoutEffect(() => {
    const read = () => setState(store.getSnapshot());
    read();
    return store.subscribe(read);
  }, [store]);
  return state;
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
