import type { StatCodeTurn } from '@/lib/statCodeTurn';
import type { ChainControls } from './playEffects';
import type { HoldStop } from '@/lib/gameActions/outsideActions';

/** `turn` paced by `context`'s port and stopped at a yield once `stopped` reads true. */
export const chainedTurn = (context: ChainControls, turn: StatCodeTurn, stopped: () => boolean): StatCodeTurn => (
  { ...turn, stop: stopped, ...(context.chainPace && { pace: context.chainPace() }) }
);

/** Runs `land` with the player's panel actions held until it settles or one of `stops` fires (Q6). */
export async function holdingActions<T>(context: ChainControls, stops: readonly HoldStop[], land: () => Promise<T>): Promise<T> {
  const release = context.holdActions?.(stops);
  try {
    return await land();
  } finally {
    release?.();
  }
}
