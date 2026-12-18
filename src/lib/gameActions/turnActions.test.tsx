// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { renderHook } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { createGameViewStore } from '@/lib/gameViewState';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import type { PlayWorld } from '@/lib/playReads';
import { buildStateSnapshot } from '@/lib/saveCodec';
import { scriptPrompts } from '@/lib/scriptPrompts';
import { tellHost } from '@/lib/scriptTells';
import { setTurnChromeEnterMsForTests, TURN_CHROME_ENTER_MS } from '@/lib/turnChrome';
import { parseTurnContent } from '@/lib/turnDigest';
import { routedLandTarget, storeLandTarget } from '@/lib/turnPipeline/landTarget';
import { sseReply, sseResponse, sseTokens, textSnapshot, textTarget } from '@/test/aiTextFixtures';
import type { ChatMessage, GameLocation, Script, WorldOverview } from '@/types';
import { createPlayContext, type PlayInputs } from './playContext';
import { createRunControl } from './runControl';
import { turnActionsOver, type TurnActionsPort } from './turnActions';
import { turnLandingOver, type TurnLandingDeps } from './turnLandingActions';
import { createTurnReadBook, turnReadsOver, type TurnReadsDeps, type TurnReadSettings } from './turnReads';
import type { TurnStartValues } from './turnStart';
import { turnTransportOver, type TransportSettings } from './turnTransport';

// The turn end waits out the action row's open time; these tests read the order, not the timing.
beforeAll(() => setTurnChromeEnterMsForTests(0));
afterAll(() => setTurnChromeEnterMsForTests(TURN_CHROME_ENTER_MS));
afterEach(() => { vi.unstubAllGlobals(); });

const harbor: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true };
const overview = { name: 'Sedge Landing', systemPrompt: '', promptOverrides: {} } as unknown as WorldOverview;
const world: PlayWorld = {
  traits: [], traitGroups: [], locations: [harbor], connections: [], playEntities: [], playStats: [], statGroups: [], options: [],
  items: [], worldOverview: overview, stats: [], worldPlaceholders: [], placeholderGroups: [], placeholders: [],
  placeholderOwners: new Map(), dictionaries: [],
};
const inputs = {
  gameData: {
    worldOverview: overview, worldScripts: [], stats: [], statGroups: [], traits: [], traitGroups: [], placeholders: [], items: [],
    dictionaries: [], worldTools: [],
  },
  libraryPersona: { libraryPersona: null, personaPending: false }, placeholderSession: {}, listRunner: null, listLanding: {},
  passQueue: null, playWorld: world, playSession: { placeholders: [], rolls: { world: {} } }, narrationVerbatimTurns: 4,
  characterMentions: false, sceneSwitches: { timeContext: false, aiClock: false, startWeatherSet: false },
} as unknown as PlayInputs;

const committedTurn = (turnId: string): ChatMessage[] => [
  { role: 'user', content: 'look' },
  { role: 'assistant', content: JSON.stringify({ narration: 'The harbor wakes.', choices: ['Wait'], stat_changes: [], turnId }) },
];

/** The endpoint a turn starts on, and the one a Settings change mid-turn would move it to. */
const endpointAt = (url: string) => ({ ...textTarget({ url }), presetId: null, presetName: 'Cloud' });
const startEndpoint = endpointAt('https://start.example.test/v1/chat/completions');
const laterEndpoint = endpointAt('https://later.example.test/v1/chat/completions');

/** Each request's endpoint and kind, read from its system prompt. */
interface Sent { url: string; kind: string; body: string }
const kindOf = (system: string) => {
  if (system.includes('player choice writer')) return 'choices';
  if (system.includes('You track where the characters in an interactive story go')) return 'entityMoves';
  if (system.includes('location router')) return 'router';
  if (system.includes('inventory keeper')) return 'inventory';
  if (system.includes('stat tracker')) return 'stats';
  return 'narration';
};
const REPLIES: Record<string, string> = {
  choices: '1. Walk on\n2. Wait', entityMoves: '{}', router: 'NONE', inventory: '{"operations": []}', stats: '{}',
  narration: 'The ferry bell rings twice.',
};

/** A narration that streams `frames`, then stays open until the request is stopped. */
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

/** The settings bag the app hands out, on the start endpoint. */
const appSettings = () => {
  const { result, unmount } = renderHook(() => useSettings(), { wrapper: SettingsProvider });
  const settings = { ...result.current, resolveEndpointForKind: () => startEndpoint } as unknown as TurnReadSettings['settings'];
  unmount();
  return settings;
};

const setup = (options: {
  history?: ChatMessage[];
  narration?: (signal: AbortSignal | null | undefined) => Response;
  /** The read-aloud fails as it starts. */
  voiceFails?: boolean;
  scripts?: Script[];
} = {}) => {
  localStorage.clear();
  const playStore = createPlaythroughStore({
    ...emptyPlaythrough(), currentLocation: harbor, isGameStarted: true, fullMessageHistory: options.history ?? committedTurn('t0'),
    choices: ['Wait'],
  });
  // Each committed page has its snapshot, as a played game does.
  const pages = playStore.get('fullMessageHistory').length / 2;
  const moment = { timestamp: 'seeded', gameplayText: '', currentPage: 1 };
  playStore.set('gameStates', Array.from({ length: pages }, () => buildStateSnapshot(playStore.snapshot(), moment)));
  const viewStore = createGameViewStore();
  const { play, set } = createPlayContext();
  set({ ...inputs, gameData: { ...inputs.gameData, worldScripts: options.scripts ?? [] } } as PlayInputs);
  const run = createRunControl();
  const settings = appSettings();
  const reads: TurnReadSettings = { settings, aiSnapshot: textSnapshot(startEndpoint), declinedWorldPrompts: false, imageAttachments: false };
  const transportSettings = (endpoint = startEndpoint, streamNarrationAudio = false): TransportSettings => ({
    settings: textSnapshot(endpoint), resolveEndpoint: () => endpoint, tools: [], worldTools: [], enabledTools: {}, toolsEnabled: false,
    toolSnapshot: () => { throw new Error('No request here builds a Tool Snapshot'); },
    showSilentRequests: false, noteReasoningReply: () => {}, noteSchemaRejected: () => {}, streamNarrationAudio,
  });
  // What a render hands out now; a Settings change or a Fade-in toggle replaces it.
  const live: { values: TurnStartValues } = { values: { reads, transport: transportSettings(), paced: false, chatLayout: false } };
  const sent: Sent[] = [];
  const effects: string[] = [];
  const drain = { release: () => {} };
  const fade = {
    push: () => {}, finish: () => {}, reset: () => {},
    drained: () => new Promise<void>((resolve) => { drain.release = resolve; }),
  };
  const crawl = { push: () => {}, finish: () => {}, reset: () => {} };
  let onSent: (kind: string) => void = () => {};
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const { messages } = JSON.parse(init?.body as string) as { messages: { role: string; content: string }[] };
    const kind = kindOf(messages.find((m) => m.role === 'system')?.content ?? '');
    sent.push({ url, kind, body: init?.body as string });
    onSent(kind);
    if (kind === 'narration' && options.narration) return options.narration(init?.signal);
    return sseResponse(sseReply(REPLIES[kind]));
  }));

  const transport = turnTransportOver({
    playStore, viewStore, play, run,
    statCode: { prepareTurnStartCode: (...args) => landing.prepareTurnStartCode(...args) },
    port: {
      settings: () => live.values.transport,
      reveal: () => ({ fade, crawl, paced: live.values.paced }),
      readAloud: () => ({
        streamStart: () => effects.push('read:start'), streamSentence: (text: string) => effects.push(`read:${text}`),
        streamEnd: () => effects.push('read:end'), streamCancel: () => effects.push('read:cancel'),
      }) as never,
      quoteReading: () => {},
      showFailure: () => {},
      notify: (notice) => effects.push(`notice:${notice.kind}`),
      mounted: () => true,
    },
  });
  const readsDeps: TurnReadsDeps = {
    playStore, play, run, target: () => playStore.snapshot(), book: createTurnReadBook(),
    port: { settings: () => live.values.reads, openingCue: () => 'START' },
  };
  const target = routedLandTarget(storeLandTarget(playStore), () => null);
  const landingDeps: TurnLandingDeps = {
    playStore, viewStore, play, run, target, reads: turnReadsOver(readsDeps),
    sceneImage: { run: async () => { effects.push('sceneImage'); } },
    port: {
      settings: () => live.values.reads.settings, mounted: () => true, callouts: () => {}, chipsShown: () => {}, weatherChange: () => {},
      prompts: (timing) => tellHost(scriptPrompts, timing, () => {}, () => {}),
      landNarration: (written) => transport.landNarration(written),
      restoreFailed: () => {},
    },
  };
  const landing = turnLandingOver(landingDeps);
  let snapshots = 0;
  const port: TurnActionsPort = {
    startValues: () => live.values,
    saveGameState: () => buildStateSnapshot(playStore.snapshot(), { timestamp: `snapshot ${++snapshots}`, gameplayText: '', currentPage: 1 }),
    autosave: () => effects.push(`autosave:${playStore.get('gameStates').length}`),
    drainStatDeltas: () => {}, dropStatDeltas: () => effects.push('dropDeltas'), dismissCommandPreview: () => {},
    voiceOver: async () => {
      effects.push('voiceOver');
      if (options.voiceFails) throw new Error('The voice model is gone');
    },
    prompts: (timing) => tellHost(scriptPrompts, timing, () => {}, () => {}),
    reportWeather: () => {}, startWeatherSet: () => false, toolScriptSource: () => undefined, showHostedNotices: () => {},
    mounted: () => true,
  };
  const actions = turnActionsOver({
    playStore, viewStore, play, run, target, book: readsDeps.book, reads: readsDeps, landing: landingDeps, family: landing, transport, port,
  });
  return {
    playStore, viewStore, run, actions, live, sent, effects, drain, transportSettings,
    on: (listener: (kind: string) => void) => { onSent = listener; },
  };
};

const lastTurn = (history: readonly ChatMessage[]) => parseTurnContent(history.at(-1)?.content ?? '');

describe('a send', () => {
  it('lands the turn, then takes its page snapshot, counts it and autosaves it once', async () => {
    const t = setup();
    await t.actions.send('I wave.');

    const history = t.playStore.get('fullMessageHistory');
    expect(history.slice(2).map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(lastTurn(history)?.narration).toBe('The ferry bell rings twice.');
    // The second page's snapshot holds the landed turn.
    const states = t.playStore.get('gameStates');
    expect(states).toHaveLength(2);
    expect(states[1].choices).toEqual(['Walk on', 'Wait']);
    expect(states[1].isGameStarted).toBe(true);
    expect(t.viewStore.get('committedTurns')).toBe(1);
    expect(t.effects.filter((e) => e.startsWith('autosave'))).toEqual(['autosave:2']);
    expect(t.playStore.get('isWaitingForAI')).toBe(false);
    expect(t.run.abortController.current).toBeNull();
    expect(t.run.runningTurn.current).toBeNull();
  });

  it('sends every request of its turn to the endpoint it started on after a Settings change mid-turn', async () => {
    const t = setup();
    // The player moves the endpoint while the narration streams.
    t.on((kind) => {
      if (kind === 'narration') t.live.values = { ...t.live.values, transport: t.transportSettings(laterEndpoint) };
    });
    await t.actions.send('I wave.');

    expect(t.sent.map((s) => s.kind)).toContain('choices');
    expect(t.sent.filter((s) => s.url !== startEndpoint.url)).toEqual([]);
  });

  it('trims the narration history under the settings it started with after a Settings change mid-turn', async () => {
    const t = setup({ history: [
      { role: 'user', content: 'look' },
      { role: 'assistant', content: JSON.stringify({ narration: 'A gull lands. ![gull](gull.png)', choices: ['Wait'], stat_changes: [], turnId: 't0' }) },
    ] });
    const reads = t.live.values.reads;
    t.live.values = { ...t.live.values, reads: { ...reads, settings: { ...reads.settings, stripLinksAndImages: false } } };
    const sending = t.actions.send('I wave.');
    // The player turns Strip Links And Images on while the turn's runs before the AI are still going.
    t.live.values = { ...t.live.values, reads: { ...reads, settings: { ...reads.settings, stripLinksAndImages: true } } };
    await sending;

    expect(t.sent.find((s) => s.kind === 'narration')?.body).toContain('gull.png');
  });

  it('draws the scene image the settings it started with ask for after a Settings change mid-turn', async () => {
    const t = setup();
    const reads = t.live.values.reads;
    const withAuto = (sceneImageAuto: boolean) => ({ ...reads, settings: { ...reads.settings, sceneImageAuto, imageGenDisabled: false } });
    t.live.values = { ...t.live.values, reads: withAuto(true) };
    const sending = t.actions.send('I wave.');
    t.live.values = { ...t.live.values, reads: withAuto(false) };
    await sending;

    expect(t.effects).toContain('sceneImage');
  });

  it('waits for the paced reveal it started under after the Fade-in toggle turns it off mid-turn', async () => {
    const t = setup();
    t.live.values = { ...t.live.values, paced: true };
    const sending = t.actions.send('I wave.');
    // The player turns Fade-in off while the turn's runs before the AI are still going.
    t.live.values = { ...t.live.values, paced: false };
    await vi.waitFor(() => expect(t.sent.map((s) => s.kind)).toContain('choices'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(t.viewStore.get('narrationSettled')).toBe(false);
    expect(t.viewStore.get('choicesReady')).toBe(false);

    t.drain.release();
    await sending;
    expect(t.viewStore.get('narrationSettled')).toBe(true);
    expect(t.playStore.get('choices')).toEqual(['Walk on', 'Wait']);
  });

  it('streams the read-aloud it started with after the voice unloads mid-turn', async () => {
    const t = setup({ narration: () => sseResponse(sseTokens(['The bell rings. ', 'Gulls cry.'])) });
    t.live.values = { ...t.live.values, transport: t.transportSettings(startEndpoint, true) };
    t.viewStore.set('voiceLoaded', true);
    const sending = t.actions.send('I wave.');
    // The voice unloads while the turn's runs before the AI are still going.
    t.viewStore.set('voiceLoaded', false);
    await sending;

    expect(t.effects).toEqual(expect.arrayContaining(['read:start', 'read:The bell rings.', 'read:Gulls cry.', 'read:end']));
  });
});

describe('Stop', () => {
  it('keeps a narration that came through, starts the game and snapshots the page without counting a turn', async () => {
    const t = setup({ history: [], narration: (signal) => hanging(sseTokens(['The fog ']).slice(0, -1), signal) });
    t.playStore.set('isGameStarted', false);
    const sending = t.actions.send('I wave.');
    await vi.waitFor(() => expect(t.playStore.get('fullMessageHistory').at(-1)?.role).toBe('assistant'));

    t.actions.abortGeneration();
    await sending;

    expect(lastTurn(t.playStore.get('fullMessageHistory'))?.narration).toBe('The fog ');
    expect(t.playStore.get('isGameStarted')).toBe(true);
    expect(t.playStore.get('gameStates')).toHaveLength(1);
    expect(t.viewStore.get('committedTurns')).toBe(0);
    expect(t.effects.some((e) => e.startsWith('autosave'))).toBe(false);
    expect(t.playStore.get('isWaitingForAI')).toBe(false);
    expect(t.run.abortController.current).toBeNull();
  });

  it('drops a turn stopped before its narration came through and puts the last choices back', async () => {
    const t = setup({ narration: (signal) => hanging([], signal) });
    const pagesBefore = t.playStore.get('gameStates');
    const sending = t.actions.send('I wave.');
    await vi.waitFor(() => expect(t.sent.map((s) => s.kind)).toContain('narration'));
    expect(t.playStore.get('choices')).toEqual([]);

    t.actions.abortGeneration();
    await sending;

    expect(t.playStore.get('fullMessageHistory')).toEqual(committedTurn('t0'));
    expect(t.playStore.get('choices')).toEqual(['Wait']);
    expect(t.viewStore.get('debugTurns').at(-1)?.aborted).toBe(true);
    expect(t.playStore.get('gameStates')).toBe(pagesBefore);
  });
});

describe('Stop while the turn lands', () => {
  it('lets the landing finish, then snapshots, counts and autosaves the turn', async () => {
    // The After script asks the player, so the landing waits on the answer.
    const ask: Script = { id: 'after0', timing: 'after', code: "player.ask('Door?', ['Left', 'Right']); return 0;" };
    const t = setup({ scripts: [ask] });
    // The prompt panel the player answers in.
    onTestFinished(scriptPrompts.subscribe(() => {}));
    const sending = t.actions.send('I wave.');
    await vi.waitFor(() => expect(scriptPrompts.pending()).toHaveLength(1));
    expect(t.run.landingController.current).not.toBeNull();

    t.actions.abortGeneration();
    expect(t.playStore.get('isWaitingForAI')).toBe(true);
    expect(t.run.abortController.current).not.toBeNull();
    await sending;

    expect(lastTurn(t.playStore.get('fullMessageHistory'))?.narration).toBe('The ferry bell rings twice.');
    expect(t.playStore.get('gameStates')).toHaveLength(2);
    expect(t.viewStore.get('committedTurns')).toBe(1);
    expect(t.effects.filter((e) => e.startsWith('autosave'))).toEqual(['autosave:2']);
    expect(t.playStore.get('isWaitingForAI')).toBe(false);
    expect(t.run.abortController.current).toBeNull();
  });
});

describe('a written page one', () => {
  it('stands after a later failure and takes its snapshot once the turn has reset', async () => {
    // The read-aloud of page one fails, after the page is already the story.
    const t = setup({ history: [], voiceFails: true });
    t.playStore.set('isGameStarted', false);
    t.viewStore.set('voiceLoaded', true);
    await t.actions.send('START', { writtenNarration: 'The tide is out.' });

    expect(t.effects).toContain('voiceOver');
    expect(lastTurn(t.playStore.get('fullMessageHistory'))?.narration).toBe('The tide is out.');
    expect(t.playStore.get('isGameStarted')).toBe(true);
    expect(t.playStore.get('gameStates')).toHaveLength(1);
    expect(t.viewStore.get('committedTurns')).toBe(1);
    expect(t.effects.filter((e) => e.startsWith('autosave'))).toEqual(['autosave:1']);
  });
});
