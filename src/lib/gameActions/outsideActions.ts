/**
 * The player's panel actions that wait for a Script Landing (Q6). While any landing holds, an action queues, and
 * the queue applies in click order once the last hold ends. One queue for each mounted game.
 */
/** A stop input a hold watches; only an `AbortSignal` ends the hold when it fires. */
export type HoldStop = { readonly aborted: boolean } | null | undefined;

export interface OutsideActions {
  /** Runs `action` now, or once no landing holds. */
  run(action: () => void): void;
  /** Whether `run` would queue now. */
  held(): boolean;
  /** Whether queued actions wait now. */
  waiting(): boolean;
  /** Holds every action until the call it returns, or until one of `stops` fires: a stopped landing lands nothing. Holds nest. */
  hold(stops?: readonly HoldStop[]): () => void;
  /** True once no landing holds and every action queued before it ran; false when `clear` dropped them. */
  idle(): Promise<boolean>;
  /** Drops every queued action: a loaded save replaced the play. */
  clear(): void;
  /** Counts the `clear` calls, so an action held elsewhere can tell it outlived its play. */
  generation(): number;
}

export function createOutsideActions(): OutsideActions {
  let holds = 0;
  let queue: (() => void)[] = [];
  let cleared = 0;
  const idlers = new Set<(drained: boolean) => void>();

  // An action that starts a landing holds again, so the rest wait for that one too.
  const flush = () => {
    while (holds === 0 && queue.length) {
      const action = queue.shift()!;
      try {
        action();
      } catch (error) {
        console.error('A queued panel action failed:', error);
      }
    }
  };

  const run = (action: () => void) => {
    if (holds > 0) queue.push(action);
    else action();
  };

  return {
    run,
    held: () => holds > 0,
    waiting: () => queue.length > 0,
    hold(stops = []) {
      if (stops.some((stop) => stop?.aborted)) return () => {};
      holds += 1;
      let released = false;
      const signals = stops.filter((stop): stop is AbortSignal => stop instanceof AbortSignal);
      const release = () => {
        if (released) return;
        released = true;
        for (const signal of signals) signal.removeEventListener('abort', release);
        holds -= 1;
        flush();
      };
      for (const signal of signals) signal.addEventListener('abort', release, { once: true });
      return release;
    },
    idle: () => new Promise((resolve) => {
      idlers.add(resolve);
      run(() => {
        idlers.delete(resolve);
        resolve(true);
      });
    }),
    clear() {
      queue = [];
      cleared += 1;
      for (const resolve of idlers) resolve(false);
      idlers.clear();
    },
    generation: () => cleared,
  };
}
