import type { ChainPace } from '@/lib/scriptChainPace';

/**
 * A pace that yields once, before run `n + 1` of the chain it serves, and runs `atYield` inside that yield. Every other
 * break passes with no yield, so a test sees exactly one.
 */
export function yieldAfterRun(n: number, atYield: () => void | Promise<void> = () => {}): ChainPace {
  let runs = 0;
  return {
    due: () => {
      runs += 1;
      return runs === n + 1;
    },
    yield: async () => { await atYield(); },
  };
}

/** A pace that never yields. */
export const neverYield: ChainPace = { due: () => false, yield: async () => {} };
