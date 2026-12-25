/**
 * How a Script Chain shares the main thread: it yields to the browser between runs once a slice has run for the
 * budget, so the page draws a frame. Tests pass their own port to force a yield after run N.
 */

/** The slice length after which the chain yields at its next break between runs. One ~8 ms run past it stays under ~33 ms. */
export const CHAIN_BUDGET_MS = 16;

/** The chain's yield and its clock. */
export interface ChainPace {
  /** The current slice has run for the budget, so the chain should yield before its next run. */
  due(): boolean;
  /** Leaves the task; the next slice starts when it resolves. */
  yield(): Promise<void>;
}

interface PrioritizedScheduler { yield(): Promise<void> }

/** `scheduler.yield()` where the browser has it, else a MessageChannel post, never a timer. Each post's
 *  channel closes once it fires, so no port holds a test process open. */
export function yieldToBrowser(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: Partial<PrioritizedScheduler> }).scheduler;
  if (typeof scheduler?.yield === 'function') return scheduler.yield();
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(0);
  });
}

/** The browser's pace: a slice starts after each yield. A chain often starts late in a long task (the send), so it
 *  yields before its first run too. */
export function browserPace(now: () => number = () => performance.now(), budgetMs = CHAIN_BUDGET_MS): ChainPace {
  let sliceStart = Number.NEGATIVE_INFINITY;
  return {
    due: () => now() - sliceStart >= budgetMs,
    yield: async () => {
      await yieldToBrowser();
      sliceStart = now();
    },
  };
}

/** Thrown at a yield when a stop input fired; the chain lands nothing. */
export class ScriptChainStopped extends Error {
  override name = 'ScriptChainStopped';
  constructor() {
    // eslint-disable-next-line i18next/no-literal-string -- developer error; every landing catches it and lands nothing
    super('The Script Chain stopped');
  }
}

export const isChainStopped = (error: unknown): error is ScriptChainStopped => error instanceof ScriptChainStopped;
