import { useEffect, useLayoutEffect, useRef, useState, type DependencyList } from 'react';
import { usePlaythroughStore } from '@/contexts/GameplayContext';
import { useGameViewStore } from '@/contexts/GameViewStoreContext';
import { usePlayContext } from '@/contexts/GameActionsContext';
import { watchStores, type StoreWatch, type WatchKey } from '@/lib/gameActions/storeWatch';

type Effect = typeof useEffect;

/** A mounted watch's handle. */
export interface StoreWatchHandle {
  /** Runs it again now, whatever the key holds. */
  rerun: () => void;
}

/** A watch hook that mounts and reruns in the phase `effect` runs in. */
const watchHook = (effect: Effect) => function useWatch(
  key: () => WatchKey, run: () => void | (() => void), deps: DependencyList = [],
): StoreWatchHandle {
  const playStore = usePlaythroughStore();
  const viewStore = useGameViewStore();
  const play = usePlayContext();
  const latest = useRef({ key, run });
  // Committed callbacks only: a render that never commits leaves the watch on the last one that did.
  useLayoutEffect(() => { latest.current = { key, run }; });
  const watch = useRef<StoreWatch | null>(null);
  effect(() => {
    const started = watchStores({ playStore, viewStore, play }, () => latest.current.key(), () => latest.current.run());
    watch.current = started;
    return () => { started.stop(); watch.current = null; };
  }, [playStore, viewStore, play]);
  // A change the stores do not hold (a setting, a layout value) or a new store runs it again, as an effect's dependency would.
  effect(() => { watch.current?.rerun(); }, [playStore, viewStore, play, ...deps]);
  const [handle] = useState<StoreWatchHandle>(() => ({ rerun: () => watch.current?.rerun() }));
  return handle;
};

/**
 * An effect keyed on store state: `run` runs at mount, when `deps` change, and after the writes of a task that move
 * `key`. It renders nothing, so the caller does not re-render for what it watches. `run` may return a cleanup.
 */
export const useStoreWatch = watchHook(useEffect);

/** As `useStoreWatch`, mounted and rerun in the layout phase. */
export const useStoreLayoutWatch = watchHook(useLayoutEffect);
