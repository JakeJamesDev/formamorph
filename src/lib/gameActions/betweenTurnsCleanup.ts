import type { PlaythroughStore } from '@/lib/playthroughState';
import type { RunControl } from './runControl';

/** What the watch reads and calls. */
export interface BetweenTurnsCleanupDeps {
  playStore: PlaythroughStore;
  run: Pick<RunControl, 'abortController'>;
  /** The family's cleanup step. */
  cleanup: () => void;
}

/**
 * Runs the cleanup after the history or the waiting flag changes while no turn runs, and once at the start. The
 * writes of one task make one run, after the last of them. Returns the stop.
 */
export const watchBetweenTurnsCleanup = ({ playStore, run, cleanup }: BetweenTurnsCleanupDeps): (() => void) => {
  let history = playStore.get('fullMessageHistory');
  let waiting = playStore.get('isWaitingForAI');
  let scheduled = false;
  let live = true;
  const flush = () => {
    scheduled = false;
    if (live && !playStore.get('isWaitingForAI') && !run.abortController.current) cleanup();
  };
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(flush);
  };
  const unsubscribe = playStore.subscribe(() => {
    const nextHistory = playStore.get('fullMessageHistory');
    const nextWaiting = playStore.get('isWaitingForAI');
    if (nextHistory === history && nextWaiting === waiting) return;
    history = nextHistory;
    waiting = nextWaiting;
    schedule();
  });
  schedule();
  return () => { live = false; unsubscribe(); };
};
