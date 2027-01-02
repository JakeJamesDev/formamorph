import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Tool } from '@/types';
import { createDocsIndex } from '@/lib/docs/docsIndex';
import { askHelp } from '@/lib/formaquestion/helpSession';
import { helpSettingsOf } from '@/lib/formaquestion/helpSettings';
import { hostedPromptEstimate } from '@/lib/hostedAi/hostedPromptCount';
import { hostedSession as appHostedSession, HostedSession } from '@/lib/hostedAi/hostedSession';
import { HOSTED_CHAT_URL, HOSTED_STATE_URL } from '@/lib/hostedAi/hostedUrls';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import { summarizeDescription } from '@/lib/summarize';
import { TOOL_CATALOG } from '@/lib/tools/toolCatalog';
import AuthService from '@/services/AuthService';
import { sseFrame, sseResponse, textSnapshot, textTarget } from '@/test/aiTextFixtures';
import { buildAiRequestSpec } from './aiRequestSpec';
import { isCantFit } from './aiStream';
import { streamAiToolLoop, type AiToolLoopEvent } from './toolLoop';

// --- A proxy whose state route serves a canned window and whose chat route answers from a script ---------

const GET_ENTITY: Tool = TOOL_CATALOG.find((t) => t.id === 'get_entity')!;

const STATE = {
  tier: 'supporter', state: 'ready', window: 20000, maxTokens: 800, tokenMargin: 500, tokenRatio: 4, largerTier: true,
  model: { id: 'entry-1', capabilities: { tools: true, reasoning: null } },
  percentUsed: 10, turnsLeft: 90, resetAt: '2026-11-01T00:00:00.000Z', acknowledged: [], warnThresholds: [75, 90],
};

const target = () => textTarget({
  endpointId: 'formamorph-ai', url: HOSTED_CHAT_URL, apiToken: '', model: 'entry-1', maxTokens: 800, hosted: true,
  reasoning: { ...UNKNOWN_REASONING_CAPABILITY, tools: true, sources: { tools: 'native' } },
});

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

/** The chat route's script: one response per call. A call past the script fails the test. */
function proxyFetch(state: Record<string, unknown>, chat: Array<() => Response> = []) {
  const chatBodies: unknown[] = [];
  let next = 0;
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === HOSTED_STATE_URL) return json({ success: true, data: state });
    chatBodies.push(JSON.parse(String(init?.body)));
    const entry = chat[next++];
    if (!entry) throw new Error(`Unscripted chat call #${next}`);
    return entry();
  }) as unknown as typeof fetch;
  return { fetchImpl, chatBodies };
}

async function sessionOn(state: Record<string, unknown>, chat: Array<() => Response> = []) {
  const proxy = proxyFetch(state, chat);
  const session = new HostedSession({ credential: () => 'token-a', fetchImpl: proxy.fetchImpl });
  await session.refresh();
  return { session, ...proxy };
}

const narration = (tools: readonly Tool[] = [GET_ENTITY]) => buildAiRequestSpec(textSnapshot(target()), {
  systemPrompt: 'You narrate a harbor town.',
  messages: [{ role: 'user', content: 'I greet Bram at the dock.' }],
  requestType: 'narration',
  tools,
});

const reply = (content: string) => () => sseResponse([sseFrame({ content }), sseFrame({}, 'stop'), 'data: [DONE]\n\n']);
const callReply = () => () => sseResponse([
  `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', type: 'function', function: { name: GET_ENTITY.name, arguments: '{"name":"Bram"}' } }] }, finish_reason: null }] })}\n\n`,
  sseFrame({}, 'tool_calls'),
  'data: [DONE]\n\n',
]);

/** Runs one request through the tool loop; resolves every event it yielded and the error it ended with. */
async function run(spec: ReturnType<typeof narration>, session: HostedSession, fetchImpl: typeof fetch, execute = vi.fn(async () => ({ text: 'Bram is the harbor master.' }))) {
  const events: AiToolLoopEvent[] = [];
  let error: unknown = null;
  try {
    for await (const event of streamAiToolLoop(spec, { hostedSession: session, fetchImpl, execute, captureRounds: true })) events.push(event);
  } catch (e) {
    error = e;
  }
  return { events, error, execute };
}

afterEach(() => { vi.unstubAllGlobals(); AuthService.token = null; appHostedSession.reset(); });

// --- Tests ------------------------------------------------------------------------------------------------

describe('the pre-send window check on Formamorph AI', () => {
  it('sends nothing when the offered tools take the body over the window, and reports can\'t-fit', async () => {
    const spec = narration();
    const estimate = hostedPromptEstimate(spec.body, 4);
    const withoutTools = hostedPromptEstimate({ messages: spec.body.messages }, 4);
    const window = estimate - 1;
    // The messages alone fit: only the tools put this body over.
    expect(withoutTools).toBeLessThanOrEqual(window);
    const { session, fetchImpl, chatBodies } = await sessionOn({ ...STATE, window });

    const { error } = await run(spec, session, fetchImpl);

    expect(chatBodies).toEqual([]);
    expect(isCantFit(error)).toBe(true);
    expect(isCantFit(error) && error.cantFit).toEqual({ source: 'hosted', estimate, window, ratio: 4, largerTier: true });
  });

  it('sends a body whose estimate equals the window, margin or not', async () => {
    const spec = narration();
    const { session, fetchImpl, chatBodies } = await sessionOn({ ...STATE, window: hostedPromptEstimate(spec.body, 4) }, [reply('You wave.')]);

    const { error } = await run(spec, session, fetchImpl);

    expect(error).toBeNull();
    expect(chatBodies).toHaveLength(1);
  });

  it('counts 4 characters per token when the state names no ratio', async () => {
    const spec = narration();
    const window = hostedPromptEstimate(spec.body, 4);
    const { tokenRatio: _ratio, ...noRatio } = STATE;
    const unset = await sessionOn(noRatio, [reply('You wave.')]);
    // The same window under a denser ratio is over: the ratio is what decides.
    const dense = await sessionOn({ ...STATE, window, tokenRatio: 2 });

    expect((await run(spec, unset.session, unset.fetchImpl)).error).toBeNull();
    expect(isCantFit((await run(spec, dense.session, dense.fetchImpl)).error)).toBe(true);
    expect(unset.chatBodies).toHaveLength(1);
    expect(dense.chatBodies).toEqual([]);
  });

  it('leaves the check to the server when the state has no window', async () => {
    const spec = narration();
    const { session, fetchImpl, chatBodies } = await sessionOn({ ...STATE, window: null }, [reply('You wave.')]);

    expect((await run(spec, session, fetchImpl)).error).toBeNull();
    expect(chatBodies).toHaveLength(1);
  });

  it('ends a tool round that goes over the window with can\'t-fit, keeping the round that ran', async () => {
    const spec = narration();
    const window = hostedPromptEstimate(spec.body, 4) + 20;
    const { session, fetchImpl, chatBodies } = await sessionOn({ ...STATE, window, largerTier: false }, [callReply()]);
    // A long entity record: its result is what takes the next round over.
    const execute = vi.fn(async () => ({ text: 'Bram keeps the harbor ledger. '.repeat(40) }));

    const { events, error } = await run(spec, session, fetchImpl, execute);

    expect(execute).toHaveBeenCalledTimes(1);
    expect(chatBodies).toHaveLength(1);
    expect(isCantFit(error) && error.cantFit).toMatchObject({ source: 'hosted', largerTier: false });
    const rounds = events.filter((e) => e.type === 'toolRound');
    expect(rounds).toHaveLength(1);
    expect(JSON.stringify(rounds[0])).toContain('harbor ledger');
  });
});

describe('the callers outside a turn on Formamorph AI', () => {
  /** The app's own session on a one-token window, which no request fits. */
  async function appSessionOverWindow() {
    AuthService.token = 'token-a';
    const proxy = proxyFetch({ ...STATE, window: 1 });
    vi.stubGlobal('fetch', proxy.fetchImpl);
    await appHostedSession.refresh();
    return proxy;
  }

  it('a single-text call reports can\'t-fit and sends nothing', async () => {
    const proxy = await appSessionOverWindow();

    const error = await summarizeDescription('A tall keeper of the harbor.', { prompt: 'Summarize it.', snapshot: textSnapshot(target()) }).catch((e: unknown) => e);

    expect(isCantFit(error)).toBe(true);
    expect(proxy.chatBodies).toEqual([]);
  });

  it('a Help question reports can\'t-fit and sends nothing', async () => {
    const proxy = await appSessionOverWindow();
    const index = createDocsIndex({ pages: { Library: '# Library\n\nYour tiles.\n' }, sidebar: '- [Library](Library)\n' });

    let error: unknown = null;
    try {
      for await (const event of askHelp({ question: 'How do I import a world?', settings: helpSettingsOf({}), snapshot: textSnapshot(target()), index, fetchImpl: proxy.fetchImpl })) void event;
    } catch (e) {
      error = e;
    }

    expect(isCantFit(error)).toBe(true);
    expect(proxy.chatBodies).toEqual([]);
  });
});
