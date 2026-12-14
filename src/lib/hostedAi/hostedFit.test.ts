// A Formamorph AI request over its window rebuilds its trimmable part smaller and sends one that fits. Each case
// runs the real builders (history banding, the planner band, Help's story so far) against a fake proxy.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildAiRequestSpec } from '@/lib/aiRequest/aiRequestSpec';
import { isCantFit } from '@/lib/aiRequest/aiStream';
import { transportRequest, type TransportContext, type TransportEvent, type TransportTarget } from '@/lib/aiRequest/requestTransport';
import { streamAiToolLoop } from '@/lib/aiRequest/toolLoop';
import { createDocsIndex } from '@/lib/docs/docsIndex';
import { askHelp } from '@/lib/formaquestion/helpSession';
import { helpSettingsOf } from '@/lib/formaquestion/helpSettings';
import { storySoFar } from '@/lib/formaquestion/storySoFar';
import type { GameWorldInput } from '@/lib/formaquestion/gameWorld';
import { buildPlayerView } from '@/lib/formaquestion/playerView';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import { TOOL_CATALOG } from '@/lib/tools/toolCatalog';
import { buildBandedHistory, buildVerbatimHistory, historyReserve, parseTurns } from '@/lib/turnBanding';
import { buildPlannerBand, plannerBandFit, type PlannerBandInput } from '@/lib/turnPipeline/plannerBand';
import { emptyTurnMaterial, type TurnMaterial } from '@/lib/turnPipeline/turnPlan';
import { TURN_PASSES } from '@/lib/turnPipeline/turnPasses';
import { testInput } from '@/lib/turnPipeline/turnTestInputs';
import AuthService from '@/services/AuthService';
import { sseFrame, sseResponse, textSnapshot, textTarget } from '@/test/aiTextFixtures';
import { openWorld } from '@/test/helpFixtures';
import type { ChatMessage, Tool } from '@/types';
import { budgetFit } from './hostedFit';
import { hostedPromptEstimate } from './hostedPromptCount';
import { hostedSession as appHostedSession, HostedSession } from './hostedSession';
import { HOSTED_CHAT_URL, HOSTED_STATE_URL } from './hostedUrls';

// --- The proxy, the session and the request layer ---------------------------------------------------------

const STATE = {
  tier: 'supporter', state: 'ready', window: 20000, maxTokens: 800, tokenMargin: 500, tokenRatio: 4, largerTier: true,
  model: { id: 'entry-1', capabilities: { tools: true, reasoning: null } },
  percentUsed: 10, turnsLeft: 90, resetAt: '2026-11-01T00:00:00.000Z', acknowledged: [], warnThresholds: [75, 90],
};

interface SentBody { messages: { role: string; content: string }[]; tools?: unknown[] }

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
const reply = (content: string) => () => sseResponse([sseFrame({ content }), sseFrame({}, 'stop'), 'data: [DONE]\n\n']);

/** The chat route answers from `chat`, one entry per call; a call past it fails the test. */
function proxyFetch(window: number, chat: Array<() => Response> = []) {
  const chatBodies: SentBody[] = [];
  let next = 0;
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === HOSTED_STATE_URL) return json({ success: true, data: { ...STATE, window } });
    chatBodies.push(JSON.parse(String(init?.body)) as SentBody);
    const entry = chat[next++];
    if (!entry) throw new Error(`Unscripted chat call #${next}`);
    return entry();
  }) as unknown as typeof fetch;
  return { fetchImpl, chatBodies };
}

async function sessionOn(window: number, chat: Array<() => Response> = []) {
  const proxy = proxyFetch(window, chat);
  const session = new HostedSession({ credential: () => 'token-a', fetchImpl: proxy.fetchImpl });
  await session.refresh();
  return { session, ...proxy };
}

const hostedTarget = (): TransportTarget => ({
  ...textTarget({
    endpointId: 'formamorph-ai', url: HOSTED_CHAT_URL, apiToken: '', model: 'entry-1', maxTokens: 800, hosted: true,
    reasoning: { ...UNKNOWN_REASONING_CAPABILITY, tools: true, sources: { tools: 'native' } },
  }),
  presetId: null,
  presetName: 'Formamorph AI',
});

const context = (fetchImpl: typeof fetch, session: HostedSession): TransportContext => ({
  settings: textSnapshot(hostedTarget()),
  resolveEndpoint: () => hostedTarget(),
  tools: [],
  worldTools: [],
  enabledTools: {},
  toolsEnabled: false,
  toolSnapshot: () => { throw new Error('No request here builds its own Tool Snapshot'); },
  showSilentRequests: false,
  noteReasoningReply: () => {},
  noteSchemaRejected: () => {},
  fetchImpl,
  hostedSession: session,
});

/** The body the request layer builds for a system prompt and messages, as the server counts it. */
const estimateOf = (systemPrompt: string, messages: ChatMessage[]) =>
  hostedPromptEstimate(buildAiRequestSpec(textSnapshot(hostedTarget()), { systemPrompt, messages, requestType: 'narration' }).body, 4);

const sentEstimate = (body: SentBody) => hostedPromptEstimate(body, 4);

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); AuthService.token = null; appHostedSession.reset(); });

// --- A long game -------------------------------------------------------------------------------------------

/** `count` committed turns, each with a summary; the turn number is in the text so a test can see which rode. */
function longGame(count: number): ChatMessage[] {
  return Array.from({ length: count }, (_, i): ChatMessage[] => [
    { role: 'user', content: `I walk the harbor, step ${i + 1}.` },
    {
      role: 'assistant',
      content: JSON.stringify({
        narration: `Turn ${i + 1}: the gulls wheel over the nets while Bram counts the crates by the water. `.repeat(6),
        choices: [], stat_changes: [], turnId: `t${i + 1}`, summary: `Turn ${i + 1}: you walked the harbor with Bram.`,
      }),
    },
  ]).flat();
}

const pass = (id: string) => TURN_PASSES.find((record) => record.id === id)!;

const SYSTEM = 'You narrate a harbor town.';
const ACTION = 'I greet Bram at the dock.';

/** The narration's material over a verbatim history, with the refit the game gives it. */
function narrationMaterial(turnCount: number) {
  const turns = parseTurns(longGame(turnCount));
  const rebuild = vi.fn((budgetCap: number) => buildVerbatimHistory(turns, 1_000_000, 0, 0, [], '', false, { margin: 0, budgetCap }));
  const built = buildVerbatimHistory(turns, 1_000_000, 0, 0, [], '', false, { margin: 0 });
  const fit = budgetFit(rebuild, (history) => history.tokens, built);
  const material: TurnMaterial = {
    ...emptyTurnMaterial({ action: ACTION, effectiveAction: ACTION, turnId: 'now', baseCtx: {}, destinations: [] }),
    narrationSystemPrompt: SYSTEM,
    trimmedHistory: built.messages,
    historyRuns: built.runs,
    refitHistory: (over) => {
      const history = fit(over);
      return history && { trimmedHistory: history.messages, historyRuns: history.runs };
    },
  };
  return { material, built, rebuild };
}

/** Runs the narration through the request transport; resolves its text or error, and what it captured. */
async function sendNarration(material: TurnMaterial, session: HostedSession, fetchImpl: typeof fetch) {
  const request = pass('narration').buildRequest(testInput(), material);
  const events: TransportEvent[] = [];
  const text = await transportRequest(request, context(fetchImpl, session), (event) => events.push(event)).catch((error: unknown) => error);
  return { text, events, request };
}

// --- Tests ----------------------------------------------------------------------------------------------------

describe('a narration over the Formamorph AI window', () => {
  it('rebuilds with less history, oldest first, and sends one body that fits', async () => {
    const { material, built } = narrationMaterial(12);
    const user = pass('narration').buildRequest(testInput(), material).messages.at(-1)!;
    const fixed = estimateOf(SYSTEM, [user]);
    const full = estimateOf(SYSTEM, [...built.messages, user]);
    // Room for about half the history.
    const window = fixed + Math.floor((full - fixed) / 2);
    const { session, fetchImpl, chatBodies } = await sessionOn(window, [reply('Bram nods.')]);

    const { text, events } = await sendNarration(material, session, fetchImpl);

    expect(text).toBe('Bram nods.');
    expect(chatBodies).toHaveLength(1);
    const sent = chatBodies[0];
    expect(sentEstimate(sent)).toBeLessThanOrEqual(window);
    const sentText = JSON.stringify(sent.messages);
    expect(sentText).toContain('Turn 12:');
    expect(sentText).not.toContain('Turn 1:');
    expect(sent.messages.at(-1)!.content).toBe(user.content);
    // The AI context viewer shows what was sent.
    const captured = events.find((e): e is Extract<TransportEvent, { type: 'responseCaptured' }> => e.type === 'responseCaptured');
    expect(captured?.response.messages).toEqual(sent.messages);
  });

  it('reports can\'t-fit when the fixed parts are over, after the history is empty', async () => {
    const { material, rebuild } = narrationMaterial(6);
    const user = pass('narration').buildRequest(testInput(), material).messages.at(-1)!;
    const window = estimateOf(SYSTEM, [user]) - 1;
    const { session, fetchImpl, chatBodies } = await sessionOn(window);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const { text } = await sendNarration(material, session, fetchImpl);

    expect(isCantFit(text)).toBe(true);
    expect(chatBodies).toEqual([]);
    // The trimmable part was empty before the can't-fit.
    expect(rebuild.mock.results.at(-1)!.value.messages).toEqual([]);
  });

  describe('on a banded history with a player note', () => {
    const turns = parseTurns(longGame(8));
    // A long note: hundreds of tokens the fit can never trim.
    const NOTE = 'Bram owes me a boat, and the harbor master knows it. '.repeat(30).trim();
    const band = (budgetCap?: number) => buildBandedHistory({
      turns, contextWindow: 1_000_000, promptTokens: 0, ...historyReserve(true, 800), verbatimFloor: 3, keywords: [], actionEntities: [],
      rehydrateCap: 0, recapPrompt: 'What happened so far?', notes: [{ id: 'n1', text: NOTE, anchorTurn: 2 }], budgetCap,
    });
    const send = async (window: number) => {
      const rebuild = vi.fn((budgetCap: number) => band(budgetCap));
      const fit = budgetFit(rebuild, (history) => history.tokens, band());
      const material: TurnMaterial = {
        ...emptyTurnMaterial({ action: ACTION, effectiveAction: ACTION, turnId: 'now', baseCtx: {}, destinations: [] }),
        narrationSystemPrompt: SYSTEM,
        trimmedHistory: band().messages,
        refitHistory: (over) => { const h = fit(over); return h && { trimmedHistory: h.messages, historyRuns: h.runs }; },
      };
      const { session, fetchImpl, chatBodies } = await sessionOn(window, [reply('Bram nods.')]);
      const { text } = await sendNarration(material, session, fetchImpl);
      return { text, chatBodies, rebuild };
    };
    const user = () => pass('narration').buildRequest(testInput(), emptyTurnMaterial({ action: ACTION, effectiveAction: ACTION, turnId: 'now', baseCtx: {}, destinations: [] })).messages.at(-1)!;
    const newestVerbatim = 'Turn 8: the gulls wheel';

    it('drops the newest verbatim turn last and keeps the note', async () => {
      // Room for the note, the newest turn and little else.
      const lean = band(0);
      const window = estimateOf(SYSTEM, [...lean.messages, user()]) + 200;

      const { text, chatBodies } = await send(window);

      expect(text).toBe('Bram nods.');
      const sentText = JSON.stringify(chatBodies[0].messages);
      expect(sentEstimate(chatBodies[0])).toBeLessThanOrEqual(window);
      expect(sentText).toContain(NOTE);
      expect(sentText).toContain(newestVerbatim);
      expect(sentText).not.toContain('Turn 6: the gulls wheel');
    });

    it('stops as soon as a rebuild holds nothing less, with the note still there', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      // The note alone is one token over: no rebuild can make room.
      const window = estimateOf(SYSTEM, [...band(0).messages, user()]) - 1;

      const { text, chatBodies, rebuild } = await send(window);

      expect(isCantFit(text)).toBe(true);
      expect(chatBodies).toEqual([]);
      expect(JSON.stringify(rebuild.mock.results.at(-1)!.value.messages)).toContain(NOTE);
      // Each rebuild drops at least one turn, and the first that drops none ends the fit.
      expect(rebuild.mock.calls.length).toBeLessThanOrEqual(turns.length + 1);
    });
  });
});

describe('a thinking call over the Formamorph AI window', () => {
  it('rebuilds its planner band smaller and sends one that fits', async () => {
    const turns = parseTurns(longGame(14));
    const input: PlannerBandInput = {
      turns, template: 'Plan the turn.', ctx: {}, contextWindow: 1_000_000, verbatimFloor: 1, milestoneDrop: null, recapPrompt: 'What happened?',
      relevanceScores: null, memoryLimit: null, memoryPriority: 0, memoryFloor: 0, stickyIds: null, notes: [], fallbackLastStory: '', hosted: true,
    };
    const band = buildPlannerBand(input);
    const material: TurnMaterial = {
      ...emptyTurnMaterial({ action: ACTION, effectiveAction: ACTION, turnId: 'now', baseCtx: {}, destinations: [] }),
      plannerRecap: band.recap,
      lastStory: band.lastStory,
      refitPlanner: plannerBandFit(input, band),
    };
    const request = pass('thinking').buildRequest(testInput({}, { thinkingMode: 'precall' }), material);
    const full = estimateOf(request.systemPrompt, request.messages as ChatMessage[]);
    // Over by a few digests: the opening and the newest stay, and the next oldest go.
    const window = full - 40;
    const { session, fetchImpl, chatBodies } = await sessionOn(window, [reply('Cast: Bram.')]);

    const text = await transportRequest(request, context(fetchImpl, session), () => {});

    expect(text).toBe('Cast: Bram.');
    expect(chatBodies).toHaveLength(1);
    expect(sentEstimate(chatBodies[0])).toBeLessThanOrEqual(window);
    const sentText = chatBodies[0].messages.at(-1)!.content;
    expect(sentText).toContain(ACTION);
    expect(sentText).toContain('Turn 13:');
    expect(sentText).toContain('Turn 1:');
    expect(sentText).not.toContain('Turn 2:');
  });
});

describe('a tool round over the Formamorph AI window', () => {
  const GET_ENTITY: Tool = TOOL_CATALOG.find((t) => t.id === 'get_entity')!;
  const callReply = () => () => sseResponse([
    `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', type: 'function', function: { name: GET_ENTITY.name, arguments: '{"name":"Bram"}' } }] }, finish_reason: null }] })}\n\n`,
    sseFrame({}, 'tool_calls'),
    'data: [DONE]\n\n',
  ]);

  it('rebuilds the history, keeps the round, and continues', async () => {
    const turns = parseTurns(longGame(10));
    const user: ChatMessage = { role: 'user', content: ACTION };
    const specOf = (history: ChatMessage[]) => buildAiRequestSpec(textSnapshot(hostedTarget()), {
      systemPrompt: SYSTEM, messages: [...history, user], requestType: 'narration', tools: [GET_ENTITY],
    });
    const built = buildVerbatimHistory(turns, 1_000_000, 0, 0, [], '', false, { margin: 0 });
    const fit = budgetFit((budgetCap) => buildVerbatimHistory(turns, 1_000_000, 0, 0, [], '', false, { margin: 0, budgetCap }), (h) => h.tokens, built);
    const spec: ReturnType<typeof specOf> = { ...specOf(built.messages), fit: (over) => { const h = fit(over); return h && specOf(h.messages).body; } };
    const ledger = 'Bram keeps the harbor ledger. '.repeat(40);
    // The first round fits; the long result takes the second over.
    const window = hostedPromptEstimate(spec.body, 4) + 20;
    const { session, fetchImpl, chatBodies } = await sessionOn(window, [callReply(), reply('Bram waves back.')]);
    const execute = vi.fn(async () => ({ text: ledger }));

    let content = '';
    for await (const event of streamAiToolLoop(spec, { hostedSession: session, fetchImpl, execute })) {
      if (event.type === 'done') content = event.result.content;
    }

    expect(content).toBe('Bram waves back.');
    expect(execute).toHaveBeenCalledTimes(1);
    expect(chatBodies).toHaveLength(2);
    const second = chatBodies[1];
    expect(sentEstimate(second)).toBeLessThanOrEqual(window);
    expect(second.messages.length).toBeLessThan(chatBodies[0].messages.length + 2);
    expect(second.messages.at(-1)).toMatchObject({ role: 'tool', content: ledger });
    expect(second.messages.at(-3)).toMatchObject({ role: 'user', content: ACTION });
    expect(JSON.stringify(second.messages)).toContain('Turn 10:');
  });
});

describe('a Help question over the Formamorph AI window', () => {
  const index = createDocsIndex({ pages: { Library: '# Library\n\nYour tiles.\n' }, sidebar: '- [Library](Library)\n' });
  const history = longGame(10);
  const story = (budget?: number) => storySoFar({ turns: parseTurns(history), memoryDigests: true, verbatimFloor: 3, milestoneDrop: null, stripMedia: false, budget });
  const game = (start = story(), storyWithin: GameWorldInput['storyWithin'] = story) => (): GameWorldInput => ({
    view: buildPlayerView({ world: { entities: [], locations: [], traits: [] }, chain: [], history, persona: null, resolve: (text) => text }),
    story: start,
    storyWithin,
    lore: [],
    loreVectors: null,
    resolve: (text) => text,
  });
  const exchanges = [
    { question: 'OLDEST: what is a tile?', answer: 'A tile is a world on your board. '.repeat(30) },
    { question: 'NEWEST: how do I group tiles?', answer: 'Drag one tile onto another. '.repeat(30) },
  ];

  /** Asks on the app's session with `window`; resolves every chat body it sent and the error it ended with. */
  async function askWith(window: number, { earlier = exchanges, world = game() } = {}) {
    AuthService.token = 'token-a';
    const proxy = proxyFetch(window, [reply('Turn 10 was at the harbor.')]);
    vi.stubGlobal('fetch', proxy.fetchImpl);
    await appHostedSession.refresh();
    let error: unknown = null;
    try {
      for await (const event of askHelp({
        question: 'What happened at the harbor?',
        settings: helpSettingsOf({ mascot: false, sources: { keyword: true, aiPicks: false, semantic: false } }),
        snapshot: textSnapshot(hostedTarget()),
        index,
        history: earlier,
        world: { ...openWorld(), lean: 'game', game: world },
        fetchImpl: proxy.fetchImpl,
      })) void event;
    } catch (e) {
      error = e;
    }
    appHostedSession.reset();
    return { bodies: proxy.chatBodies, error };
  }
  const ask = async (window: number) => (await askWith(window)).bodies;

  /** The body sent with room to spare, and its parts' estimates. */
  async function roomy() {
    const [body] = await ask(1_000_000);
    const userTurn = body.messages.at(-1)!;
    const withoutExchanges = { messages: [body.messages[0], userTurn] };
    const withoutOldest = { messages: [body.messages[0], ...body.messages.slice(3)] };
    return { body, full: sentEstimate(body), withoutExchanges: sentEstimate(withoutExchanges), withoutOldest: sentEstimate(withoutOldest) };
  }

  it('drops the oldest earlier exchange first', async () => {
    const { body, withoutOldest } = await roomy();
    expect(body.messages.map((m) => m.content).join('\n')).toContain('OLDEST');

    const [sent] = await ask(withoutOldest);

    const text = sent.messages.map((m) => m.content).join('\n');
    expect(text).not.toContain('OLDEST');
    expect(text).toContain('NEWEST');
    expect(sent.messages.at(-1)!.content).toBe(body.messages.at(-1)!.content);
  });

  it('shrinks the story so far once no earlier exchange is left', async () => {
    const { body, withoutExchanges } = await roomy();
    const window = withoutExchanges - 300;

    const [sent] = await ask(window);

    expect(sentEstimate(sent)).toBeLessThanOrEqual(window);
    expect(sent.messages).toHaveLength(2);
    const turn = sent.messages[1].content;
    expect(turn.length).toBeLessThan(body.messages.at(-1)!.content.length);
    expect(turn).toContain('Turn 10:');
  });

  it("reports can't-fit once the story is at its smallest, one token over", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // The smallest story the builder makes, with no earlier exchange: the part no rebuild can cut.
    const least = (await askWith(1_000_000, { earlier: [], world: game(story(0)) })).bodies[0];
    const storyWithin = vi.fn(story);

    const { bodies, error } = await askWith(sentEstimate(least) - 1, { world: game(story(), storyWithin) });

    expect(isCantFit(error)).toBe(true);
    expect(bodies).toEqual([]);
    // The story was rebuilt to its smallest before the can't-fit.
    expect(storyWithin).toHaveBeenCalled();
    expect(storyWithin.mock.results.at(-1)!.value.text).toBe(story(0).text);
  });
});

describe('the narration history budget', () => {
  const turns = parseTurns(longGame(20));
  const PROMPT = 1000;
  /** The turns a banded history keeps under `window` with `reserve` held for the reply. */
  const kept = (window: number, hosted: boolean) => buildBandedHistory({
    turns, contextWindow: window, promptTokens: PROMPT, ...historyReserve(hosted, 800), verbatimFloor: 20, keywords: [], actionEntities: [],
    rehydrateCap: 0, recapPrompt: '',
  }).counts.turnsVerbatim;
  /** The smallest window at which a history keeps every turn verbatim. */
  const fullAt = (hosted: boolean) => {
    let window = PROMPT;
    while (kept(window, hosted) < turns.length) window += 50;
    return window;
  };

  it('on Formamorph AI fills the window less the prompt alone; elsewhere it keeps the reserve and the margin', () => {
    const history = buildBandedHistory({
      turns, contextWindow: 1_000_000, promptTokens: PROMPT, maxTokens: 0, margin: 0, verbatimFloor: 20, keywords: [],
      actionEntities: [], rehydrateCap: 0, recapPrompt: '',
    }).tokens;
    const exact = PROMPT + history;
    expect(kept(exact, true)).toBe(turns.length);
    expect(kept(exact, false)).toBeLessThan(turns.length);
    expect(fullAt(false)).toBeGreaterThan(fullAt(true));
  });
});
