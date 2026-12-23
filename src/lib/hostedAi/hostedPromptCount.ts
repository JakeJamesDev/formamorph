import { CHARS_PER_TOKEN } from '@/lib/memoryUtils';
import { recordOf, type HostedState } from './hostedState';

/** Characters per token when the hosted state names no ratio. */
const DEFAULT_TOKEN_RATIO = 4;

/** The part of a request body the server counts. */
export interface CountedBody {
  messages: readonly unknown[];
  tools?: readonly unknown[];
}

/* eslint-disable no-restricted-syntax, i18next/no-literal-string -- wire field names the server keeps */
const MESSAGE_FIELDS = ['role', 'content', 'name', 'tool_calls', 'tool_call_id'] as const;

const pick = (source: Record<string, unknown>, fields: readonly string[]): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const field of fields) if (source[field] !== undefined) out[field] = source[field];
  return out;
};

const reduceFunction = (fn: unknown, fields: readonly string[]) => pick(recordOf(fn) ?? {}, fields);

const reduceMessage = (raw: unknown): Record<string, unknown> => {
  const out = pick(recordOf(raw) ?? {}, MESSAGE_FIELDS);
  if (Array.isArray(out.content)) {
    out.content = out.content.flatMap((part) => {
      const p = recordOf(part);
      return p?.type === 'text' && typeof p.text === 'string' ? [{ type: 'text', text: p.text }] : [];
    });
  }
  if (Array.isArray(out.tool_calls)) {
    out.tool_calls = out.tool_calls.map((call) => ({
      ...pick(recordOf(call) ?? {}, ['id', 'type']),
      function: reduceFunction(recordOf(call)?.function, ['name', 'arguments']),
    }));
  }
  return out;
};

const reduceTool = (raw: unknown) => ({
  type: 'function',
  function: reduceFunction(recordOf(raw)?.function, ['name', 'description', 'parameters', 'strict']),
});

/* eslint-enable no-restricted-syntax, i18next/no-literal-string */

/**
 * The prompt tokens Formamorph AI estimates for a request body: the JSON of its reduced messages and tools,
 * at `ratio` characters per token, rounded up. Mirrors the server's upstream body builder and window check.
 */
export function hostedPromptEstimate(body: CountedBody, ratio: number | null): number {
  const chars = JSON.stringify(body.messages.map(reduceMessage)).length
    + (body.tools ? JSON.stringify(body.tools.map(reduceTool)).length : 0);
  return Math.ceil(chars / (ratio ?? DEFAULT_TOKEN_RATIO));
}

/** A request the window can't hold. */
export interface OverWindow {
  estimate: number;
  window: number;
  /** Characters per token the estimate counted at. */
  ratio: number;
  largerTier: boolean;
}

/** A request its window can't hold, and whose window it was; only Formamorph AI's numbers are estimates. */
export type CantFit =
  | (OverWindow & { source: 'hosted' })
  | { source: 'engine' | 'endpoint'; estimate: number; window: number };

/** How far a body is over the hosted window, or null when it fits or no window is known. */
export function overHostedWindow(body: CountedBody, hosted: HostedState | null): OverWindow | null {
  if (hosted?.window == null) return null;
  return overWindow(body, hosted.window, hosted.tokenRatio ?? DEFAULT_TOKEN_RATIO, hosted.largerTier === true);
}

/** The estimated tokens a prompt may hold on the player's own endpoint: the most that fits, and the size a trim aims for. */
export interface PromptRoom {
  limit: number;
  target: number;
}

/** How far a body is over its target on the player's own endpoint, or null while it is within the limit. */
export function overPromptRoom(body: CountedBody, { limit, target }: PromptRoom): OverWindow | null {
  return overWindow(body, limit, CHARS_PER_TOKEN, false) && overWindow(body, target, CHARS_PER_TOKEN, false);
}

function overWindow(body: CountedBody, window: number, ratio: number, largerTier: boolean): OverWindow | null {
  const estimate = hostedPromptEstimate(body, ratio);
  return estimate > window ? { estimate, window, ratio, largerTier } : null;
}
