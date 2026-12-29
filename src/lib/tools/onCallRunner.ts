/**
 * A turn's On Call World Tool runs. Each run reads the turn as `prepare` builds it and applies its writes at
 * once, so the next run, and every prompt built after it, reads them (Q38, Q40).
 */
import type { Tool } from '@/types';
import { runStatCodeTurn, type SavedScriptWrites, type StatCodeTurn, type StatCodeTurnResult } from '@/lib/statCodeTurn';
import type { ToolArgs } from './toolRunner';
import type { OnCallOutcome, OnCallRunner } from './worldToolTurn';
import { landsNothingOn, reportChainFailure } from '@/lib/chainFailure';

/** One run's turn, and how its result applies to live state. */
export interface OnCallRun {
  turn: StatCodeTurn;
  land: (result: StatCodeTurnResult) => void | Promise<void>;
  /** Holds the player's panel actions until the call it returns (Q6). */
  holdActions?: () => () => void;
}

/** Runs each On Call script over a fresh `prepare`; a failed script applies no write (Q3). */
export function onCallRunner(prepare: () => OnCallRun): OnCallRunner {
  return async (tool: Tool, code: string, args: ToolArgs, landing?: (writes: SavedScriptWrites) => void): Promise<OnCallOutcome> => {
    const { turn, land, holdActions } = prepare();
    const release = holdActions?.();
    try {
      const result = await runStatCodeTurn({ ...turn, triggers: [{ name: tool.name, code, args }], triggersOnly: true });
      const reply = result.reply ?? { text: null };
      // The first line only: the stack trace is the author's, not the AI's.
      if ('error' in reply) {
        return { reply: { text: JSON.stringify({ error: `The script failed: ${reply.error.split('\n')[0]}` }), failure: 'script' } };
      }
      const { triggerWrites: writes } = result;
      const landed = land(result);
      // A Stop during the wait saves the turn's calls, with what they wrote.
      if (writes) landing?.(writes);
      await landed;
      return { reply: { text: reply.text?.trim() ? reply.text : tool.emptyResult }, ...(writes ? { writes } : {}) };
    } catch (error) {
      // A stopped chain lands nothing; the request it answers has stopped too. A failed sandbox lands nothing as well.
      if (landsNothingOn(error)) {
        reportChainFailure('Error running an On Call Tool:', error);
        return { reply: { text: tool.emptyResult } };
      }
      throw error;
    } finally {
      release?.();
    }
  };
}
