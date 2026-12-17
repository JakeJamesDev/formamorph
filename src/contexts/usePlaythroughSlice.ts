import { useLayoutEffect, useReducer, useRef } from 'react';
import { useStoreSlice } from '@/contexts/storeSlice';
import { usePlaythroughStore, usePlaythroughStoreOptional } from '@/contexts/GameplayContext';
import type { PlaythroughState } from '@/lib/playthroughState';

/** One Playthrough Store slice; re-renders only when that slice changes. Writes go through the store's setters. */
export function usePlaythroughSlice<K extends keyof PlaythroughState>(key: K): PlaythroughState[K] {
  return useStoreSlice(usePlaythroughStore(), key) as PlaythroughState[K];
}

/** As `usePlaythroughSlice`, but undefined outside a game. */
export function usePlaythroughSliceOptional<K extends keyof PlaythroughState>(key: K): PlaythroughState[K] | undefined {
  return useStoreSlice(usePlaythroughStoreOptional(), key);
}

/**
 * A value `select` reads from the store; re-renders only when it changes (`Object.is`). `select` returns a slice, a
 * part of one or a primitive, never a new object.
 */
export function usePlaythroughSelector<T>(select: (state: Readonly<PlaythroughState>) => T): T {
  const store = usePlaythroughStore();
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const value = select(store.getSnapshot());
  const latest = useRef({ select, value });
  latest.current = { select, value };
  // A setState bridge, as the slice hooks: a write schedules the render and never forces a sync one.
  useLayoutEffect(() => {
    const read = () => {
      if (!Object.is(latest.current.select(store.getSnapshot()), latest.current.value)) rerender();
    };
    read();
    return store.subscribe(read);
  }, [store]);
  return value;
}

/** The whole committed playthrough; re-renders on every store change. For the game view, which reads it all. */
export const usePlaythroughState = (): Readonly<PlaythroughState> => usePlaythroughSelector((state) => state);
