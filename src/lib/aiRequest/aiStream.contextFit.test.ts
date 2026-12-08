import { describe, expect, it, vi } from 'vitest';
import type { RequestMessage, Tool } from '@/types';
import type { LocalContextOverflow } from '@/contexts/settingsDefaults';
import { createDocsIndex } from '@/lib/docs/docsIndex';
import { askHelp } from '@/lib/formaquestion/helpSession';
import { helpSettingsOf } from '@/lib/formaquestion/helpSettings';
import { budgetFit } from '@/lib/hostedAi/hostedFit';
import type { OverWindow } from '@/lib/hostedAi/hostedPromptCount';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import { TOOL_CATALOG } from '@/lib/tools/toolCatalog';
import { capabilityCheckReply, isCapabilityCheck, sseFrame, sseResponse, textSnapshot, textTarget } from '@/test/aiTextFixtures';
import { buildAiRequestSpec } from './aiRequestSpec';
import { isCantFit, streamAiRequest, type AiStreamEvent, type AiStreamSpec } from './aiStream';
import { streamAiToolLoop } from './toolLoop';
import { fitMessages } from '../../../electron/contextOverflow.cjs';

// --- A fake llama-server behind the engine proxy, counting tokens its own way ------------------------------

const ENGINE_URL = 'http://127.0.0.1:1234/v1/chat/completions';
type Policy = LocalContextOverflow;
interface WireLike { role: string; content?: unknown }

/** The fake tokenizer: one token per non-space character, plus 4 per message. Not the client's 4 per token. */
const tokensOf = (messages: readonly WireLike[]) =>
  messages.reduce((n, m) => n + 4 + (typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? '')).replace(/\s/g, '').length, 0);

/** The proxy's own Context Overflow cut against `room`, counted by the fake tokenizer. */
const proxyFit = (messages: readonly WireLike[], policy: Policy, room: number) =>
  fitMessages(messages, { policy, budget: room, count: tokensOf });

/** The tokens the proxy must keep: its largest cut, as its refusal reports them. */
const keptOf = async (messages: readonly WireLike[], policy: Policy) => {
  const fit = await proxyFit(messages, policy, -1);
  return 'overflow' in fit ? fit.overflow.kept : fit.tokens;
};

const reply = (content: string) => sseResponse([sseFrame({ content }), sseFrame({}, 'stop'), 'data: [DONE]\n\n']);
const refusalOf = (error: Record<string, unknown>) => new Response(JSON.stringify({
  error: { code: 400, message: 'the request exceeds the available context size', type: 'exceed_context_size_error', ...error },
}), { status: 400, headers: { 'Content-Type': 'application/json' } });

interface FakeEngine {
  /** The prompt room; a plain llama-server's context. */
  room: number;
  policy?: Policy;
  /** A plain llama-server: no proxy, so no room, kept count or policy in its refusal, and nothing cut. */
  plain?: boolean;
  /** Every refusal is of a body the proxy cut. */
  bodyCut?: boolean;
}

/** Answers a body the policy can fit into the room; refuses the rest with the numbers the proxy sends. */
function fakeEngine({ room, policy = 'truncateMiddle', plain = false, bodyCut = false }: FakeEngine) {
  const sent: Array<{ messages: WireLike[] }> = [];
  const refusals: Array<Record<string, unknown>> = [];
  const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { messages: WireLike[] };
    if (isCapabilityCheck(body as never)) return capabilityCheckReply();
    sent.push(body);
    const total = tokensOf(body.messages);
    const fit = plain ? null : await proxyFit(body.messages, policy, room);
    const kept = !fit ? total : 'overflow' in fit ? fit.overflow.kept : fit.tokens;
    if (!bodyCut && (fit ? !('overflow' in fit) : total <= room)) return reply('The pier holds.');
    const error = plain
      ? { n_prompt_tokens: total, n_ctx: room }
      : { n_prompt_tokens: total, n_ctx: 8192, n_prompt_room: room, n_kept_tokens: kept, overflow_policy: policy, ...(bodyCut && { body_cut: true }) };
    refusals.push(error);
    return refusalOf(error);
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
  return { fetchImpl, sent, refusals };
}

// --- Requests ----------------------------------------------------------------------------------------------

const engineTarget = (over: Parameters<typeof textTarget>[0] = {}) =>
  textTarget({ endpointId: 'engine', url: ENGINE_URL, apiToken: '', model: 'default', localEngine: true, ...over });
const SYSTEM = 'You plan the next beat of a harbor story.';
const BAND = 'The tide climbs the old pier while the gulls argue over the nets. '.repeat(60);

const specOf = (messages: RequestMessage[], target = engineTarget(), systemPrompt = SYSTEM) =>
  buildAiRequestSpec(textSnapshot(target), { systemPrompt, messages, requestType: 'thinking' });

/** A fit that cuts `band` by a budget, as the planner band's does, and builds the body around what is left. */
function bandFit<TBody>(band: string, bodyOf: (text: string) => TBody) {
  const trim = budgetFit((budget) => band.slice(0, budget), (text) => text.length, band, 1);
  return vi.fn((over: OverWindow) => {
    const text = trim(over);
    return text === null ? null : bodyOf(text);
  });
}

/** A pass whose trimmable part is its last user turn, cut by a budget fit as the planner band is. */
function bandPass({ band = BAND, system = SYSTEM }: { band?: string; system?: string } = {}) {
  const head: RequestMessage[] = [];
  const target = engineTarget();
  const bodyOf = (text: string) => specOf([...head, { role: 'user', content: text }], target, system).body;
  const fit = bandFit(band, bodyOf);
  const spec: AiStreamSpec = { ...specOf([...head, { role: 'user', content: band }], target, system), fit };
  return { spec, fit };
}

async function run(spec: AiStreamSpec, fetchImpl: typeof fetch) {
  const events: AiStreamEvent[] = [];
  let error: unknown = null;
  try {
    for await (const event of streamAiRequest(spec, { fetchImpl })) events.push(event);
  } catch (e) {
    error = e;
  }
  return { events, error };
}

const lastUser = (body: { messages: WireLike[] }) => body.messages.at(-1)?.content;
const requestBodies = (events: AiStreamEvent[]) =>
  events.flatMap((e) => (e.type === 'debug' && e.debug.kind === 'request' ? [e.debug.body] : []));

// --- Tests -------------------------------------------------------------------------------------------------

describe('a context refusal from the built-in engine', () => {
  it('trims the last user turn to the room and resends once, and the resend answers', async () => {
    const { spec, fit } = bandPass();
    const engine = fakeEngine({ room: tokensOf(spec.body.messages) - 300 });

    const { events, error } = await run(spec, engine.fetchImpl);

    expect(error).toBeNull();
    expect(engine.sent).toHaveLength(2);
    expect(fit).toHaveBeenCalled();
    const resent = String(lastUser(engine.sent[1]));
    expect(BAND.startsWith(resent) && resent.length < BAND.length).toBe(true);
    const done = events.at(-1);
    expect(done?.type === 'done' && done.result.content).toBe('The pier holds.');
    // The viewer's last request is the one resent.
    expect(lastUser(requestBodies(events).at(-1)!)).toBe(resent);
  });

  it('does not resend a rebuild that changes only middle messages, and reports can\'t-fit', async () => {
    const head: RequestMessage[] = [
      { role: 'user', content: 'I step off the ferry.' },
      { role: 'assistant', content: 'Gulls wheel over the pier. '.repeat(30) },
      { role: 'user', content: 'I look for Bram.' },
      { role: 'assistant', content: 'Bram waves from the nets. '.repeat(30) },
    ];
    const messages: RequestMessage[] = [...head, { role: 'user', content: BAND }];
    let trims = 0;
    // A history fit: it shortens the earlier replies, then has nothing left.
    const fit = vi.fn(() => (trims++ < 2
      ? specOf(messages.map((m) => (m.role === 'assistant' ? { ...m, content: String(m.content).slice(0, 40 >> trims) } : m))).body
      : null));
    const spec: AiStreamSpec = { ...specOf(messages), fit };
    const kept = await keptOf(spec.body.messages, 'truncateMiddle');
    const engine = fakeEngine({ room: kept - 100 });

    const { error } = await run(spec, engine.fetchImpl);

    expect(engine.sent).toHaveLength(1);
    expect(fit).toHaveBeenCalled();
    expect(isCantFit(error) && error.cantFit).toEqual({ source: 'engine', estimate: kept, window: kept - 100 });
  });

  it('reports a second refusal as can\'t-fit with that refusal\'s numbers', async () => {
    // The band is sparse in tokens, so cutting it saves fewer tokens than the measured ratio expects.
    // The system prompt is dense, which keeps the measured ratio far from the band's.
    const { spec, fit } = bandPass({ band: 'a '.repeat(2000), system: 'x'.repeat(3000) });
    const { fetchImpl, sent, refusals } = fakeEngine({ room: tokensOf(spec.body.messages) - 1000, policy: 'stopAtLimit' });

    const { error } = await run(spec, fetchImpl);

    expect(fit).toHaveBeenCalled();
    expect(sent).toHaveLength(2);
    expect(refusals).toHaveLength(2);
    expect(isCantFit(error) && error.cantFit).toEqual({ source: 'engine', estimate: refusals[1].n_kept_tokens, window: refusals[1].n_prompt_room });
  });

  it('gives a refusal of a body the proxy cut no retry', async () => {
    const { spec, fit } = bandPass();
    const engine = fakeEngine({ room: 100, bodyCut: true });

    const { error } = await run(spec, engine.fetchImpl);

    expect(engine.sent).toHaveLength(1);
    expect(fit).not.toHaveBeenCalled();
    expect(isCantFit(error) && error.cantFit).toMatchObject({ source: 'engine' });
  });

  it('reports can\'t-fit at once for a pass with no fit', async () => {
    const spec = specOf([{ role: 'user', content: BAND }]);
    const engine = fakeEngine({ room: 100 });

    const { error } = await run(spec, engine.fetchImpl);

    expect(engine.sent).toHaveLength(1);
    expect(isCantFit(error)).toBe(true);
  });

  it('reports can\'t-fit when the fit runs out before the kept part fits', async () => {
    const { spec, fit } = bandPass();
    // Not even the system prompt fits.
    const engine = fakeEngine({ room: 5 });

    const { error } = await run(spec, engine.fetchImpl);

    expect(fit).toHaveBeenCalled();
    expect(engine.sent).toHaveLength(1);
    expect(isCantFit(error)).toBe(true);
  });
});

describe('which turns the engine keeps', () => {
  const longFirst = 'I step off the ferry with a crate of letters. '.repeat(40);
  /** A pass whose fit shortens only the first user turn, once. */
  const firstTurnPass = () => {
    const tail: RequestMessage[] = [{ role: 'assistant', content: 'Bram waves.' }, { role: 'user', content: BAND }];
    let trimmed = false;
    const fit = vi.fn(() => {
      if (trimmed) return null;
      trimmed = true;
      return specOf([{ role: 'user', content: 'I step off the ferry.' }, ...tail]).body;
    });
    return { spec: { ...specOf([{ role: 'user', content: longFirst }, ...tail]), fit } as AiStreamSpec, fit };
  };
  const roomFor = async (spec: AiStreamSpec, policy: Policy) => (await keptOf(spec.body.messages, policy)) - 200;

  it('resends a shorter first user turn under Truncate Middle, which keeps it', async () => {
    const { spec } = firstTurnPass();
    const engine = fakeEngine({ room: await roomFor(spec, 'truncateMiddle'), policy: 'truncateMiddle' });

    const { error } = await run(spec, engine.fetchImpl);

    expect(error).toBeNull();
    expect(engine.sent).toHaveLength(2);
  });

  it('does not resend it under Rolling Window, which drops it', async () => {
    const { spec, fit } = firstTurnPass();
    const engine = fakeEngine({ room: await roomFor(spec, 'rollingWindow'), policy: 'rollingWindow' });

    const { error } = await run(spec, engine.fetchImpl);

    expect(fit).toHaveBeenCalled();
    expect(engine.sent).toHaveLength(1);
    expect(isCantFit(error)).toBe(true);
  });
});

describe('a context refusal from a plain llama-server', () => {
  it('resends a rebuild that changes only middle messages, since it keeps every message', async () => {
    const head = (reply: string): RequestMessage[] => [
      { role: 'user', content: 'I step off the ferry.' },
      { role: 'assistant', content: reply },
    ];
    const long = 'Gulls wheel over the pier. '.repeat(60);
    const fit = vi.fn(() => specOf([...head('Gulls wheel.'), { role: 'user', content: 'I look for Bram.' }], textTarget()).body);
    const spec: AiStreamSpec = { ...specOf([...head(long), { role: 'user', content: 'I look for Bram.' }], textTarget()), fit };
    const engine = fakeEngine({ room: tokensOf(spec.body.messages) - 200, plain: true });

    const { error } = await run(spec, engine.fetchImpl);

    expect(error).toBeNull();
    expect(engine.sent).toHaveLength(2);
    expect(engine.sent[1].messages[2].content).toBe('Gulls wheel.');
  });
});

describe('Help on the built-in engine', () => {
  it('drops earlier exchanges until the kept part fits, then resends once', async () => {
    const index = createDocsIndex({ pages: { Library: '# Library\n\nYour tiles.\n' }, sidebar: '- [Library](Library)\n' });
    // The oldest questions are the long ones, so each drop shrinks the first user turn the engine keeps.
    const history = [
      { question: 'Where do my worlds go? '.repeat(120), answer: 'The Library.' },
      { question: 'And my saves? '.repeat(60), answer: 'Beside them.' },
      { question: 'Can I sort them?', answer: 'Drag the tiles.' },
    ];
    const ask = async (fetchImpl: typeof fetch) => {
      for await (const event of askHelp({ question: 'How do I import a world?', history, settings: helpSettingsOf({}), snapshot: textSnapshot(engineTarget()), index, fetchImpl })) void event;
    };
    // Help's pick call carries no history; the answer request does.
    const answers = (sent: Array<{ messages: WireLike[] }>) => sent.filter((b) => b.messages.some((m) => m.role === 'assistant'));
    // A first ask at a huge room records the full answer request, to size the room from.
    const probe = fakeEngine({ room: 1e9 });
    await ask(probe.fetchImpl);
    const full = answers(probe.sent)[0].messages;
    // Room for the kept part once the two long questions are gone, and not before.
    const withoutLong = [full[0], ...full.slice(5)];
    const withoutOldest = [full[0], ...full.slice(3)];
    // The margin absorbs the measured ratio's error against the fake's exact count.
    const room = (await keptOf(withoutLong, 'truncateMiddle')) + 200;
    expect(await keptOf(withoutOldest, 'truncateMiddle')).toBeGreaterThan(room);
    const scoped = fakeEngine({ room });

    const error = await ask(scoped.fetchImpl).then(() => null, (e: unknown) => e);

    expect(error).toBeNull();
    const sent = answers(scoped.sent);
    expect(sent).toHaveLength(2);
    // Both long questions went; the newest exchange stayed.
    expect(sent[1].messages.map((m) => m.content)).toEqual(withoutLong.map((m) => m.content));
  });
});

describe('a tool loop on the built-in engine', () => {
  const GET_ENTITY: Tool = TOOL_CATALOG.find((t) => t.id === 'get_entity')!;
  const callReply = () => sseResponse([
    `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', type: 'function', function: { name: GET_ENTITY.name, arguments: '{"name":"Bram"}' } }] }, finish_reason: null }] })}\n\n`,
    sseFrame({}, 'tool_calls'),
    'data: [DONE]\n\n',
  ]);
  const over = () => refusalOf({ n_prompt_tokens: 1000, n_ctx: 8192, n_prompt_room: 900, n_kept_tokens: 1000, overflow_policy: 'truncateMiddle' });

  it('resends at most once per round', async () => {
    const target = engineTarget({ reasoning: { ...UNKNOWN_REASONING_CAPABILITY, tools: true, sources: { tools: 'native' } } });
    const tools = [GET_ENTITY];
    const bodyOf = (text: string) => buildAiRequestSpec(textSnapshot(target), {
      systemPrompt: SYSTEM, messages: [{ role: 'user', content: text }], requestType: 'narration', tools,
    }).body;
    const fit = bandFit(BAND, bodyOf);
    const spec = {
      ...buildAiRequestSpec(textSnapshot(target), { systemPrompt: SYSTEM, messages: [{ role: 'user', content: BAND }], requestType: 'narration', tools }),
      fit,
    };
    const script = [over, callReply, over, over];
    let next = 0;
    const fetchImpl = vi.fn(async () => {
      const entry = script[next++];
      if (!entry) throw new Error(`Unscripted call #${next}`);
      return entry();
    }) as unknown as typeof fetch;
    const execute = vi.fn(async () => ({ text: 'Bram is the harbor master.' }));

    let error: unknown = null;
    try {
      for await (const event of streamAiToolLoop(spec, { fetchImpl, execute })) void event;
    } catch (e) {
      error = e;
    }

    expect(execute).toHaveBeenCalledTimes(1);
    expect(next).toBe(4);
    expect(isCantFit(error) && error.cantFit).toEqual({ source: 'engine', estimate: 1000, window: 900 });
  });
});
