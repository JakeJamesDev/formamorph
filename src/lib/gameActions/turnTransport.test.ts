import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { TTSModalHandle } from '@/components/game/TTSModal';
import type { NarrationEvent } from '@/lib/aiRequest/narrationStream';
import type { CastNames } from '@/lib/castNames';
import type { DirectorCastMember } from '@/lib/stagedPlanning';
import type { TransportFailure } from '@/lib/aiRequest/requestTransport';
import { createGameViewStore } from '@/lib/gameViewState';
import { getGameplayText, setGameplayText } from '@/lib/gameplayTextStore';
import type { CantFitLanding } from '@/lib/hostedAi/cantFitTurn';
import { oldNamesOf } from '@/lib/oldNames';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import type { PlayWorld } from '@/lib/playReads';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import { getLiveReasoning, setLiveReasoning } from '@/lib/reasoningStreamStore';
import { setTurnChromeEnterMsForTests, TURN_CHROME_ENTER_MS } from '@/lib/turnChrome';
import { parseTurnContent, serializeTurnContent } from '@/lib/turnDigest';
import { startRunningTurn } from '@/lib/turnPipeline/runningTurn';
import { sseFrame, sseResponse, sseTokens, textSnapshot, textTarget } from '@/test/aiTextFixtures';
import { statCodeTurnOf } from '@/test/statCodeTurnFixture';
import { waitSoon } from '@/test/waitSoon';
import type { ChatMessage, Entity, GameLocation, Script } from '@/types';
import { createPlayContext, type PlayInputs } from './playContext';
import { createRunControl } from './runControl';
import { turnTransportOver, type TransportSettings, type TurnFailureNotice, type TurnTransportDeps } from './turnTransport';
import { endViewPlay } from './viewLifetimes';

// The turn end waits out the action row's open time; these tests read the release, not the timing.
beforeAll(() => setTurnChromeEnterMsForTests(0));
afterAll(() => setTurnChromeEnterMsForTests(TURN_CHROME_ENTER_MS));

const harbor: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true } as GameLocation;

const world: PlayWorld = {
  traits: [], traitGroups: [], locations: [harbor], connections: [],
  playEntities: [], playStats: [], statGroups: [], options: [], items: [], worldOverview: { name: 'Sedge' } as PlayWorld['worldOverview'],
  stats: [], worldPlaceholders: [], placeholderGroups: [], placeholders: [], placeholderOwners: new Map(), dictionaries: [],
};

const committedTurn = (turnId: string): ChatMessage[] => [
  { role: 'user', content: 'look' },
  { role: 'assistant', content: serializeTurnContent({ narration: 'The harbor wakes.', choices: ['Wait'], stat_changes: [], turnId }) },
];

const target = { ...textTarget({ url: 'https://api.example.test/v1/chat/completions', model: 'm', reasoning: UNKNOWN_REASONING_CAPABILITY }), presetId: null, presetName: 'Cloud' };

/** A reply that streams `frames`, then stays open until the request is stopped. */
const hanging = (frames: string[], signal: AbortSignal | null | undefined): Response => {
  const encoder = new TextEncoder();
  let index = 0;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      signal?.addEventListener('abort', () => controller.error(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true });
    },
    pull(controller) {
      if (index < frames.length) { controller.enqueue(encoder.encode(frames[index++])); return; }
      return new Promise(() => {});
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
};

/** What the turn's During AI Output scripts run over. */
const outputCode = (code: string) => {
  const script: Script = { id: 'out', timing: 'output', code };
  return {
    turn: statCodeTurnOf({
      stats: [], enabled: {}, previous: [], asks: [], regenApplied: {}, clock: {}, worldScripts: [script],
      ownerTraits: { acquired: [], disabledTraitIds: [], appliedValues: {}, world: { traits: [], groups: [] } },
      statNameOf: (s) => s.name, traitNameOf: (t) => t.name,
      media: { entries: [{ id: 'm-harbor', name: 'Harbor', kind: 'image' }], overrides: {}, defaults: () => ({}) },
    }),
    assembly: {},
  } as unknown as ReturnType<TurnTransportDeps['statCode']['prepareTurnStartCode']>;
};

const setup = (options: { history?: ChatMessage[]; voiceLoaded?: boolean; outputScript?: string } = {}) => {
  const playStore = createPlaythroughStore({
    ...emptyPlaythrough(), currentLocation: harbor, isGameStarted: true, fullMessageHistory: options.history ?? committedTurn('t0'),
    choices: ['Wait'],
  });
  const viewStore = createGameViewStore();
  viewStore.set('voiceLoaded', options.voiceLoaded ?? true);
  viewStore.set('debugTurns', [{ action: 'go', requests: [], turnId: 't1' }]);
  const { play, set } = createPlayContext();
  set({
    playWorld: world, libraryPersona: { libraryPersona: null, personaPending: false }, playSession: { placeholders: [], rolls: { world: {} } },
    narrationVerbatimTurns: 1, characterMentions: false, sceneSwitches: { timeContext: false, aiClock: false, startWeatherSet: false },
  } as unknown as PlayInputs);
  const run = createRunControl();
  run.currentTurnId.current = 't1';

  const effects: string[] = [];
  const failures: { failure: TransportFailure; landing: CantFitLanding }[] = [];
  const notices: TurnFailureNotice[] = [];
  const discarded: unknown[] = [];
  const readAloud = {
    streamStart: () => effects.push('read:start'),
    streamSentence: (text: string) => effects.push(`read:${text}`),
    streamEnd: () => effects.push('read:end'),
    streamCancel: () => effects.push('read:cancel'),
  } as unknown as TTSModalHandle;
  const fade = {
    push: (text: string) => { setGameplayText(text); }, finish: (text: string) => effects.push(`fade:finish:${text}`),
    reset: () => {
      effects.push('fade:reset');
      setGameplayText('');
    },
    drained: () => Promise.resolve(),
  };
  const crawl = { push: () => {}, finish: () => {}, reset: () => {} };
  let onNarration: (event: NarrationEvent) => void = () => {};
  let fetchImpl: typeof fetch = () => Promise.resolve(sseResponse([]));
  const settings = (): TransportSettings => ({
    settings: textSnapshot(target), resolveEndpoint: () => target, tools: [], worldTools: [], enabledTools: {}, toolsEnabled: false,
    toolSnapshot: () => { throw new Error('No request here builds a Tool Snapshot'); },
    showSilentRequests: false, noteReasoningReply: () => {}, noteSchemaRejected: () => {}, streamNarrationAudio: true,
  });
  const port = {
    settings,
    reveal: () => ({ fade, crawl, paced: true }),
    readAloud: () => readAloud,
    quoteReading: (event: NarrationEvent) => {
      onNarration(event);
      if (event.type === 'canceled') effects.push('quotes:cancel');
    },
    showFailure: (failure: TransportFailure, landing: CantFitLanding) => failures.push({ failure, landing }),
    notify: (notice: TurnFailureNotice) => notices.push(notice),
    mounted: () => true,
  };
  const transport = turnTransportOver({ playStore, viewStore, play, run, statCode: { prepareTurnStartCode: () => (options.outputScript ? outputCode(options.outputScript) : null) }, port });
  // The transport reads the scripted fetch through the request; tests swap it per call.
  const send = (over: Partial<Parameters<typeof transport.sendAiRequest>[0]> = {}) => transport.sendAiRequest({
    systemPrompt: 'You narrate.', messages: [{ role: 'user', content: 'go' }], type: 'narration', fetchImpl, ...over,
  });
  return {
    playStore, viewStore, run, transport, effects, failures, notices, discarded, port, send,
    respond: (impl: typeof fetch) => { fetchImpl = impl; },
    hearNarration: (listener: typeof onNarration) => { onNarration = listener; },
  };
};

/** Starts a live turn as the send does: choices held until the narration lands. */
const startTurn = (t: ReturnType<typeof setup>) => {
  const running = startRunningTurn('live');
  t.run.runningTurn.current = running;
  t.run.turnSeq.current++;
  t.run.landing.current = null;
  t.run.choicesHeld.current = true;
  t.viewStore.set('narrationSettled', false);
  t.playStore.set('fullMessageHistory', (prev) => [...prev, { role: 'user', content: 'go' }]);
  return running;
};

describe('turn transport', () => {
  it('streams a reply to the reveal, read-aloud, history and capture, then lands the narration and releases the choices', async () => {
    const t = setup();
    startTurn(t);
    t.respond(() => Promise.resolve(sseResponse(sseTokens(['The dock is quiet. ', 'Gulls cry.']))));

    const text = await t.send();

    expect(text).toBe('The dock is quiet. Gulls cry.');
    expect(t.viewStore.get('aiRequestType')).toBe('narration');
    expect(t.viewStore.get('isRevealingNarration')).toBe(true);
    expect(t.effects).toEqual(expect.arrayContaining(['read:start', 'read:The dock is quiet.', 'read:Gulls cry.', 'read:end', 'fade:finish:The dock is quiet. Gulls cry.']));
    // The partial reply rides the history under the running turn's id.
    const last = t.playStore.get('fullMessageHistory').at(-1)!;
    expect(last.role).toBe('assistant');
    expect(parseTurnContent(last.content)?.turnId).toBe('t1');
    // The capture lands on the current debug turn, its response on its own request.
    const [captured] = t.viewStore.get('debugTurns')[0].requests;
    expect(captured.response).toBe('The dock is quiet. Gulls cry.');

    // Choices streamed while held wait for the turn end.
    t.respond(() => Promise.resolve(sseResponse(sseTokens(['1. Board the boat\n2. Walk home']))));
    await t.send({ type: 'choices' });
    expect(t.playStore.get('choices')).toEqual(['Wait']);

    await t.transport.landNarration();
    expect(t.viewStore.get('narrationSettled')).toBe(true);
    expect(t.playStore.get('choices')).toEqual(['Board the boat', 'Walk home']);
    expect(t.run.choicesHeld.current).toBe(false);
  });

  it('leaves the choices held at the turn end when the world scripts may change them, and lands a stale turn end not at all', async () => {
    const t = setup();
    startTurn(t);
    t.run.choicesScripted.current = true;
    t.run.heldChoices.current = ['Board the boat'];
    await t.transport.landNarration();
    expect(t.viewStore.get('narrationSettled')).toBe(true);
    expect(t.playStore.get('choices')).toEqual(['Wait']);

    // A newer turn started while the older one's reveal drained: the older turn end changes nothing.
    t.run.choicesScripted.current = false;
    t.run.landing.current = null;
    t.viewStore.set('narrationSettled', false);
    const older = t.transport.landNarration();
    t.run.turnSeq.current++;
    await older;
    expect(t.viewStore.get('narrationSettled')).toBe(false);
    expect(t.playStore.get('choices')).toEqual(['Wait']);
  });

  it('reads the read-aloud model and the dictionary activation when a request is sent, not when the transport is built', async () => {
    const t = setup({ voiceLoaded: false });
    startTurn(t);
    t.respond(() => Promise.resolve(sseResponse(sseTokens(['One line.']))));
    await t.send();
    expect(t.effects.filter((e) => e.startsWith('read:'))).toEqual([]);

    t.viewStore.set('voiceLoaded', true);
    t.run.pendingDictionaryDebug.current = { entries: [] } as never;
    await t.send();
    expect(t.effects).toContain('read:One line.');
    expect(t.viewStore.get('debugTurns')[0].requests[1].dictionary).toEqual({ entries: [] });
  });

  it('reports a failed reply: the transport failure shows once, the turn discards and logs it', async () => {
    const t = setup({ history: [] });
    const running = startTurn(t);
    t.respond(() => Promise.resolve(new Response('boom', { status: 500 })));
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(t.send()).rejects.toThrow();
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
    // The running turn's own user message is not committed, so the opening turn reads as one.
    expect(t.failures).toHaveLength(1);
    expect(t.failures[0].landing.subject).toEqual({ kind: 'opening' });

    const atSend: ChatMessage[] = [];
    t.transport.reportTurnFailure('unknown', new Error('boom'), true, true, () => t.discarded.push({ running, history: atSend }));
    expect(t.discarded).toEqual([{ running, history: atSend }]);
    expect(t.playStore.get('isGameStarted')).toBe(false);
    expect(t.notices).toEqual([{ kind: 'failed', message: expect.any(String), error: expect.any(Error), spokeForItself: true }]);
    expect(t.playStore.get('logEntries').at(-1)?.text).toBe((t.notices[0] as { message: string }).message);
  });

  it('names the location on a later turn, its user message and partial reply aside', async () => {
    const t = setup();
    startTurn(t);
    t.playStore.set('fullMessageHistory', (prev) => [...prev, { role: 'assistant', content: serializeTurnContent({ narration: 'Half', choices: [], stat_changes: [], turnId: 't1' }) }]);
    t.respond(() => Promise.resolve(new Response('boom', { status: 500 })));
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(t.send({ type: 'choices' })).rejects.toThrow();
    logged.mockRestore();
    expect(t.failures[0].landing).toEqual({ subject: { kind: 'location', name: 'Harbor' }, benchTab: 'aiContext', locationId: 'harbor' });
  });

  it('lists a renamed character while the reply still uses the old name', async () => {
    const t = setup();
    startTurn(t);
    const vexora = { id: 'guard', name: 'Vexora' } as Entity;
    t.run.sceneListContext.current = {
      cast: null, prior: '', names: { current: { characters: [vexora] }, former: { characters: [] } } as unknown as CastNames, // only the two character lists are read
      old: oldNamesOf([{ id: 'guard', name: 'Grumald' }], { named: [vexora], isHeld: (id) => id === 'guard' }, [vexora]),
    };
    t.respond(() => Promise.resolve(sseResponse(sseTokens(['Grumald lifts the lantern. ']))));

    await t.send();

    expect(t.playStore.get('visibleEntities').map(({ name }) => name)).toEqual(['Vexora']);
  });

  it('lists no deleted character from the reply as it streams', async () => {
    const t = setup();
    startTurn(t);
    const nobody = { current: { characters: [] }, former: { characters: [] } } as unknown as CastNames; // only the two character lists are read
    t.run.sceneListContext.current = {
      cast: [{ name: 'Grumald' }, { name: 'Mira' }] as DirectorCastMember[], prior: '', names: nobody, old: oldNamesOf([], { named: [], isHeld: () => false }, [], ['Grumald']),
    };
    t.respond(() => Promise.resolve(sseResponse(sseTokens(['Grumald and Mira lift the lantern. ']))));

    await t.send();

    expect(t.playStore.get('visibleEntities').map(({ name }) => name)).toEqual(['Mira']);
  });

  it('on a Stop mid-stream cancels read-aloud and the reveal, and neither settles the narration nor releases the choices', async () => {
    const t = setup();
    startTurn(t);
    const controller = new AbortController();
    let streamed!: () => void;
    const midStream = new Promise<void>((resolve) => { streamed = resolve; });
    t.respond((_url, init) => {
      queueMicrotask(streamed);
      return Promise.resolve(hanging([sseFrame({ content: 'The tide turns. ' }), sseFrame({ content: 'A bell' })], init?.signal));
    });

    const sent = t.send({ signal: controller.signal });
    await midStream;
    await waitSoon(() => expect(t.effects).toContain('read:The tide turns.'));
    const beforeStop = t.effects.length;
    controller.abort();
    await sent.catch(() => '');

    expect(t.effects.slice(beforeStop)).toEqual(['quotes:cancel', 'fade:reset', 'read:cancel']);
    expect(t.viewStore.get('narrationSettled')).toBe(false);
    expect(t.playStore.get('choices')).toEqual(['Wait']);
    expect(t.run.choicesHeld.current).toBe(true);
  });
});

describe('a stream that outlives its play', () => {
  const savedHistory = committedTurn('saved');
  const savedScene = [{ name: 'Saved' }] as never;

  /** The load's writes and aborts that a stream can meet, in the load's order. The save action tests run the real load. */
  const loadOver = (t: ReturnType<typeof setup>, turn: AbortController) => {
    t.playStore.set('fullMessageHistory', savedHistory);
    t.playStore.set('visibleEntities', savedScene);
    t.playStore.set('choices', ['Saved choice']);
    t.run.playController.current?.abort();
    turn.abort();
    endViewPlay(t.viewStore, t.run);
    setLiveReasoning({ text: '', ms: 0, active: false });
    setGameplayText('The save.');
  };
  const expectSaved = (t: ReturnType<typeof setup>) => {
    expect(getGameplayText()).toBe('The save.');
    expect(t.playStore.get('fullMessageHistory')).toBe(savedHistory);
    expect(t.playStore.get('visibleEntities')).toBe(savedScene);
    expect(t.playStore.get('choices')).toEqual(['Saved choice']);
    expect(t.viewStore.get('liveShows')).toEqual([]);
    expect(t.viewStore.get('isRevealingNarration')).toBe(false);
    expect(getLiveReasoning().text).toBe('');
    expect(t.run.heldChoices.current).toBeNull();
  };

  it('stops its read-aloud and quotes as the play ends, and its cancel leaves the loaded narration', async () => {
    const t = setup();
    startTurn(t);
    const turn = new AbortController();
    t.respond((_url, init) => Promise.resolve(hanging([sseFrame({ content: 'The tide turns. ' }), sseFrame({ content: 'A bell' })], init?.signal)));
    const sent = t.send({ signal: turn.signal });
    await waitSoon(() => expect(t.effects).toContain('read:The tide turns.'));
    const before = t.effects.length;
    loadOver(t, turn);
    expect(t.effects.slice(before)).toEqual(['quotes:cancel', 'read:cancel']);
    await sent;
    expect(t.effects.slice(before)).toEqual(['quotes:cancel', 'read:cancel']);
    expectSaved(t);
  });

  it.each([
    ['narration', { content: 'The tide turns. A' }],
    ['reasoning', { content: '<think>Plan the storm' }],
  ])('drops the %s that arrived with its last delta', async (_name, late) => {
    const t = setup();
    startTurn(t);
    const turn = new AbortController();
    let loaded = false;
    // The load lands between two events of one network chunk.
    t.hearNarration((event) => {
      if (event.type !== 'display' || loaded) return;
      loaded = true;
      queueMicrotask(() => loadOver(t, turn));
    });
    t.respond((_url, init) => Promise.resolve(hanging([sseFrame({ content: '\n' }) + sseFrame(late)], init?.signal)));
    await t.send({ signal: turn.signal });
    expect(loaded).toBe(true);
    expectSaved(t);
  });

  it('hears nothing of the play end once its request is over', async () => {
    const t = setup();
    startTurn(t);
    t.respond(() => Promise.resolve(sseResponse(sseTokens(['One line.']))));
    await t.send();
    t.effects.length = 0;
    t.run.playController.current!.abort();
    expect(t.effects).toEqual([]);
  });

  it('drops the choices that arrived with its last delta', async () => {
    const t = setup();
    const turn = new AbortController();
    let loaded = false;
    t.playStore.subscribe(() => {
      if (loaded) return;
      loaded = true;
      queueMicrotask(() => loadOver(t, turn));
    });
    t.respond((_url, init) => Promise.resolve(hanging([sseFrame({ content: '1. Board the boat\n' }) + sseFrame({ content: '2. Walk home\n' })], init?.signal)));
    await t.send({ type: 'choices', signal: turn.signal });
    expect(loaded).toBe(true);
    expectSaved(t);
  });

  it('drops the sentences and images its During AI Output scripts still work on', async () => {
    const t = setup({ outputScript: 'narration.sentence = narration.sentence.toUpperCase(); player.show("Harbor");' });
    const running = startTurn(t);
    const turn = new AbortController();
    t.respond(() => Promise.resolve(sseResponse(sseTokens(['The tide turns. ', 'A bell rings.']))));
    const sent = t.send({ signal: turn.signal });
    // The whole reply is in, and the first sentence's script still runs.
    await new Promise<void>((resolve) => {
      t.viewStore.subscribe(() => { if (t.viewStore.get('debugTurns')[0]?.requests[0]?.response) resolve(); });
    });
    expect(t.effects).toEqual(['fade:reset', 'read:start']);
    const output = running.carried.output!.run;
    loadOver(t, turn);
    expect(await sent).toBe('The tide turns. A bell rings.');
    await waitSoon(() => expect(output.shows()).not.toEqual([]));
    expect(t.effects).toEqual(['fade:reset', 'read:start', 'quotes:cancel', 'read:cancel']);
    expectSaved(t);
  });
});
