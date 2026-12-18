import type { GameViewStore } from '@/lib/gameViewState';
import type { PlaythroughState, PlaythroughStore } from '@/lib/playthroughState';
import type { PlayContext } from './playContext';

/** What a watch reads; it runs again when one element changes (`Object.is`). */
export type WatchKey = readonly unknown[];

/** The stores a watch follows, and the play context whose input changes it follows too. */
export interface WatchedStores {
  playStore: Pick<PlaythroughStore, 'subscribe'>;
  viewStore: Pick<GameViewStore, 'subscribe'>;
  play?: Pick<PlayContext, 'subscribe'>;
}

/** Controls for a watch `watchStores` started. */
export interface StoreWatch {
  /** Runs it now, whatever the key holds. */
  rerun: () => void;
  stop: () => void;
}

const sameKey = (a: WatchKey, b: WatchKey): boolean => a.length === b.length && a.every((value, i) => Object.is(value, b[i]));

/**
 * Runs `run` after a write to either store, or a play input change, that moves `key`. The writes of one task make one
 * check, after the last of them. `run` may return a cleanup, called before its next run and at the stop.
 */
export const watchStores = (
  { playStore, viewStore, play }: WatchedStores, key: () => WatchKey, run: () => void | (() => void),
): StoreWatch => {
  let last: WatchKey | null = null;
  let cleanup: void | (() => void);
  let scheduled = false;
  let live = true;
  const flush = (force: boolean) => {
    scheduled = false;
    if (!live) return;
    const next = key();
    if (!force && last && sameKey(last, next)) return;
    last = next;
    cleanup?.();
    cleanup = run();
  };
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => flush(false));
  };
  const stops = [playStore.subscribe(schedule), viewStore.subscribe(schedule), play?.subscribe?.(schedule)];
  return {
    rerun: () => flush(true),
    stop: () => {
      live = false;
      for (const stopOne of stops) stopOne?.();
      cleanup?.();
      cleanup = undefined;
    },
  };
};

/** Every slice of `state` except the `blind` ones, as a watch key. */
export const slicesExcept = (state: Readonly<PlaythroughState>, blind: ReadonlySet<keyof PlaythroughState>): WatchKey =>
  (Object.keys(state) as (keyof PlaythroughState)[]).filter((slice) => !blind.has(slice)).map((slice) => state[slice]);

/** The slices that move no name, gate or owner: the history, the log and the turn's own run flags. */
export const RUN_SLICES: ReadonlySet<keyof PlaythroughState> = new Set([
  // eslint-disable-next-line no-restricted-syntax -- slice names
  'fullMessageHistory', 'logEntries', 'isWaitingForAI', 'choices', 'statDeltas', 'heldWrites', 'heldChanges', 'effectTime',
]);
