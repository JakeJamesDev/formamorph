// The planning probe's model call: one request to the cloud default model, with retries, its tokens and its time,
// and the parameters the app sends there. Written out, because a checkout's `.env.local` can move the app's constants.
import { HOSTED_ENDPOINT } from '@/contexts/settingsDefaults';
import type { Message } from '../retrievalScore';
import type { CallCost } from './shapes';

/** What the app sends with a narration: no temperature and no penalty, so the endpoint's own values apply. */
export const NARRATION_PARAMS = { model: 'default', max_tokens: 1024, reasoning_effort: 'none' } as const;

/** What the app sends with a planner call, apart from its reply cap: the `thinking` prompt's sampler pins. */
export const PLANNER_PARAMS = { model: 'default', temperature: 0.4, repetition_penalty: 1, repeat_penalty: 1, reasoning_effort: 'none' } as const;

export interface HostedReply extends CallCost {
  text: string;
  /** Why the reply ended: `stop`, `length` at the token cap, or null where the endpoint does not say. */
  finish: string | null;
}

interface Completion {
  choices?: { message?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

const ATTEMPTS = 4;
const TIMEOUT_MS = 180_000;

/** Sends one request and returns its reply. `ms` is the time of the attempt that answered. Throws after the last attempt. */
export async function callHosted(request: Record<string, unknown> & { messages: Message[] }, retryMs = 2000): Promise<HostedReply> {
  for (let attempt = 1; ; attempt++) {
    const started = performance.now();
    const outcome = await (async () => {
      const res = await fetch(`${HOSTED_ENDPOINT}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...request, stream: false }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) return `${res.status} ${await res.text()}`;
      return await res.json() as Completion;
    })().catch((error: unknown) => (error instanceof Error ? error.message : String(error)));
    if (typeof outcome !== 'string') {
      const [choice] = outcome.choices ?? [];
      return {
        text: choice?.message?.content ?? '', finish: choice?.finish_reason ?? null,
        promptTokens: outcome.usage?.prompt_tokens ?? null, replyTokens: outcome.usage?.completion_tokens ?? null, ms: Math.round(performance.now() - started),
      };
    }
    if (attempt >= ATTEMPTS) throw new Error(`the model call failed ${ATTEMPTS} times: ${outcome}`);
    await new Promise((resolve) => setTimeout(resolve, retryMs * attempt));
  }
}

/** The endpoint's own token count of a prompt. */
export const countPrompt = async (messages: Message[]) => (await callHosted({ ...NARRATION_PARAMS, max_tokens: 1, messages })).promptTokens;

/** The model the endpoint serves, for a run's header: the name `default` follows whatever build is up. */
export async function servedModel(): Promise<string> {
  const models = await fetch(`${HOSTED_ENDPOINT}/models`, { signal: AbortSignal.timeout(20_000) })
    .then((r) => r.json() as Promise<{ data?: { root?: string }[] }>)
    .catch(() => null);
  return `default (${models?.data?.[0]?.root ?? 'build unknown'})`;
}
