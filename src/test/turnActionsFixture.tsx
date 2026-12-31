import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { setGameplayText } from '@/lib/gameplayTextStore';
import { createPlayContext, type PlayInputs } from '@/lib/gameActions/playContext';
import { gameSnapshotsOver } from '@/lib/gameActions/gameSnapshots';
import { createRunControl } from '@/lib/gameActions/runControl';
import { turnActionsOver, type SendOptions, type TurnActionsPort } from '@/lib/gameActions/turnActions';
import { turnLandingOver, type TurnLandingDeps } from '@/lib/gameActions/turnLandingActions';
import type { ChainPace } from '@/lib/scriptChainPace';
import type { OpeningRedraw } from '@/lib/gameActions/turnRerollActions';
import { createTurnReadBook, turnReadsOver, type TurnReadsDeps, type TurnReadSettings } from '@/lib/gameActions/turnReads';
import type { TurnStartValues } from '@/lib/gameActions/turnStart';
import { turnTransportOver, type TransportSettings } from '@/lib/gameActions/turnTransport';
import { createGameViewStore } from '@/lib/gameViewState';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import type { PlayWorld } from '@/lib/playReads';
import { buildStateSnapshot, KEPT_ON_TURN_RESTORE, stateSlicesOf, writeSlices } from '@/lib/saveCodec';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import { scriptPrompts, type ScriptPromptHost } from '@/lib/scriptPrompts';
import { addTell, latestTurnId, tellHost, type TellTiming } from '@/lib/scriptTells';
import { routedLandTarget, storeLandTarget } from '@/lib/turnPipeline/landTarget';
import { sseReply, sseResponse, textSnapshot, textTarget } from '@/test/aiTextFixtures';
import type { NewGameHost } from '@/test/newGameStart/harness';
import type { ChatMessage, Entity, GameLocation, PlayerStat, Script, Skill, Tool, WorldOverview } from '@/types';

export const harbor: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true };
const overview = { name: 'Sedge Landing', systemPrompt: '', promptOverrides: {} } as unknown as WorldOverview;
/** What a world holds past its stats, scripts and entities. */
type WorldExtras = Partial<Pick<PlayWorld, 'locations' | 'skills' | 'items' | 'effects'>>;
const worldOf = (stats: PlayerStat[], entities: Entity[], extras: WorldExtras): PlayWorld => ({
  traits: [], traitGroups: [], locations: [harbor], connections: [], playEntities: entities, playStats: stats, statGroups: [], options: [],
  items: [], worldOverview: overview, stats, worldPlaceholders: [], placeholderGroups: [], placeholders: [],
  placeholderOwners: new Map(), dictionaries: [], ...extras,
});
const inputsOf = (stats: PlayerStat[], scripts: Script[], entities: Entity[], extras: WorldExtras) => ({
  gameData: {
    worldOverview: overview, worldScripts: scripts, stats, statGroups: [], traits: [], traitGroups: [], placeholders: [], items: [],
    dictionaries: [], worldTools: [], locations: extras.locations ?? [harbor],
  },
  libraryPersona: { libraryPersona: null, personaPending: false }, placeholderSession: {}, listRunner: null, listLanding: {},
  passQueue: null, playWorld: worldOf(stats, entities, extras), playSession: { placeholders: [], rolls: { world: {} } }, narrationVerbatimTurns: 4,
  characterMentions: false, sceneSwitches: { timeContext: false, aiClock: false, startWeatherSet: false },
} as unknown as PlayInputs);

/** One committed turn: the player's action and the narrator's reply. */
export const committedTurn = (turnId: string, narration = 'The harbor wakes.', choices = ['Wait']): ChatMessage[] => [
  { role: 'user', content: 'look' },
  { role: 'assistant', content: JSON.stringify({ narration, choices, stat_changes: [], turnId }) },
];

/** The endpoint a turn starts on, and the one a Settings change mid-turn would move it to. */
const endpointAt = (url: string) => ({ ...textTarget({ url }), presetId: null, presetName: 'Cloud' });
export const startEndpoint = endpointAt('https://start.example.test/v1/chat/completions');
export const laterEndpoint = endpointAt('https://later.example.test/v1/chat/completions');
/** What an endpoint that takes AI Tools reports. */
const TAKES_TOOLS = {
  ...UNKNOWN_REASONING_CAPABILITY, reasons: false, levels: [], tools: true, sources: { reasons: 'native' as const, levels: 'native' as const, tools: 'native' as const },
};

/** Each request's endpoint and kind, read from its system prompt. */
export interface Sent { url: string; kind: string; body: string }
const kindOf = (system: string) => {
  if (system.includes('player choice writer')) return 'choices';
  if (system.includes('You track where the characters in an interactive story go')) return 'entityMoves';
  if (system.includes('location router')) return 'router';
  if (system.includes('inventory keeper')) return 'inventory';
  if (system.includes('skill spotter')) return 'skillUses';
  if (system.includes('stat picker')) return 'statPick';
  if (system.includes('stat tracker')) return 'stats';
  if (system.includes('recording what one turn of an interactive story changed')) return 'summary';
  if (system.includes('how much time passes in a story')) return 'clock';
  if (system.includes('You are writing the lasting reference note')) return 'discoverEntity';
  if (system.includes('You track the weather')) return 'weather';
  if (system.includes('You keep track of where the player character is')) return 'playerPlace';
  if (system.includes('answer one question about the player character')) return 'moveCheck';
  return 'narration';
};
const REPLIES: Record<string, string> = {
  choices: '1. Walk on\n2. Wait', entityMoves: '{}', router: 'NONE', inventory: '{"operations": []}', stats: '{}', statPick: '', skillUses: '{"uses": []}',
  summary: 'The ferry bell rang.', clock: '1 hour', narration: 'The ferry bell rings twice.',
  weather: 'NONE', playerPlace: 'NONE', moveCheck: 'Yes', discoverEntity: 'A stranger.',
};

/** A reply that streams `frames`, then stays open until the request is stopped. */
export const hanging = (frames: string[], signal: AbortSignal | null | undefined): Response => {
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

/** A send the game view holds until its next render committed. */
export interface DeferredSend { action: string; options: SendOptions }

/**
 * The turn actions over a real Playthrough Store and Game View Store, a stubbed endpoint and a recording port. Each
 * committed page has its snapshot, as a played game does.
 */
export const setupTurnActions = (options: {
  history?: ChatMessage[];
  narration?: (signal: AbortSignal | null | undefined) => Response;
  /** Answers each request of `kind` in place of its canned reply. */
  reply?: Partial<Record<string, (signal: AbortSignal | null | undefined) => Response>>;
  /** The read-aloud fails as it starts. */
  voiceFails?: boolean;
  scripts?: Script[];
  stats?: PlayerStat[];
  entities?: Entity[];
  /** The world's places, the harbor alone when absent. */
  locations?: GameLocation[];
  skills?: Skill[];
  items?: PlayWorld['items'];
  effects?: PlayWorld['effects'];
  /** The Script Chains' yield port. */
  chainPace?: () => ChainPace;
  /** The game to play in place of a seeded one: its stores and world, with its own redraw of page one. The history,
   *  scripts and world content are then its own. */
  game?: NewGameHost;
  /** The Tools switch is on and the endpoint takes Tools, so the prompts offer the `game` world's own. */
  offersTools?: boolean;
  /** The Tools the player installed, each switched on. */
  playerTools?: Tool[];
} = {}) => {
  localStorage.clear();
  const { game, playerTools = [] } = options;
  const stats = options.stats ?? [];
  const playStore = game?.playStore ?? createPlaythroughStore({
    ...emptyPlaythrough(), currentLocation: harbor, isGameStarted: true, fullMessageHistory: options.history ?? committedTurn('t0'),
    choices: ['Wait'], globalStats: stats,
  });
  const pages = playStore.get('fullMessageHistory').length / 2;
  const moment = { timestamp: 'seeded', gameplayText: '', currentPage: 1 };
  if (!game) playStore.set('gameStates', Array.from({ length: pages }, () => buildStateSnapshot(playStore.snapshot(), moment)));
  const viewStore = game?.viewStore ?? createGameViewStore();
  const seeded = game ? null : createPlayContext();
  seeded?.set(inputsOf(stats, options.scripts ?? [], options.entities ?? [], {
    ...(options.locations && { locations: options.locations }), ...(options.skills && { skills: options.skills }),
    ...(options.items && { items: options.items }), ...(options.effects && { effects: options.effects }),
  }));
  const play = (game ?? seeded!).play;
  const run = game?.run ?? createRunControl();
  const settings = appSettings();
  const withTools = (endpoint: typeof startEndpoint) => (options.offersTools ? { ...endpoint, reasoning: TAKES_TOOLS } : endpoint);
  const reads: TurnReadSettings = { settings, aiSnapshot: textSnapshot(withTools(startEndpoint)), declinedWorldPrompts: false, imageAttachments: false };
  const transportSettings = (endpoint = startEndpoint, streamNarrationAudio = false): TransportSettings => ({
    settings: textSnapshot(withTools(endpoint)), resolveEndpoint: () => withTools(endpoint), tools: playerTools, worldTools: play.read().gameData.worldTools,
    enabledTools: Object.fromEntries(playerTools.map(({ id }) => [id, true])), toolsEnabled: options.offersTools ?? false, toolSnapshot: () => snapshots.toolWorld(),
    showSilentRequests: false, noteReasoningReply: () => {}, noteSchemaRejected: () => {}, streamNarrationAudio,
  });
  // What a render hands out now; a Settings change or a Fade-in toggle replaces it.
  const live: { values: TurnStartValues; redraw: OpeningRedraw | null; startWeatherSet: boolean; restoreFails?: boolean } = {
    values: { reads, transport: transportSettings(), paced: false },
    redraw: null,
    startWeatherSet: false,
  };
  const gate = { mounted: true };
  const sent: Sent[] = [];
  const effects: string[] = [];
  const deferred: DeferredSend[] = [];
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
    const replyOf = options.reply?.[kind];
    if (replyOf) return replyOf(init?.signal);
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
  const target = routedLandTarget(storeLandTarget(playStore), () => (run.rerollDraft.current?.isOpen() ? run.rerollDraft.current.target : null));
  const readsDeps: TurnReadsDeps = {
    playStore, play, run, target: () => target.state(), book: createTurnReadBook(),
    port: { settings: () => live.values.reads, openingCue: () => 'START' },
  };
  /** A run's prompt host, whose tells land on their turn as the game view's do. */
  const prompts = (timing: TellTiming): ScriptPromptHost => tellHost(scriptPrompts, timing, (tell) => {
    const turnId = run.tellTurn.current ?? latestTurnId(playStore.get('fullMessageHistory'));
    if (turnId) target.land((step) => step.set('scriptTells', (prev) => addTell(prev, turnId, tell)));
  }, () => {});
  const turnReads = turnReadsOver(readsDeps);
  const landingDeps: TurnLandingDeps = {
    playStore, viewStore, play, run, target, reads: turnReads, ...(options.chainPace && { chainPace: options.chainPace }),
    sceneImage: { run: async () => { effects.push('sceneImage'); } },
    port: {
      settings: () => live.values.reads.settings, mounted: () => true, callouts: () => {}, chipsShown: () => {}, weatherChange: () => {},
      prompts,
      landNarration: (written) => transport.landNarration(written),
      restoreFailed: () => {},
    },
  };
  const landing = turnLandingOver(landingDeps);
  let states = 0;
  const saveGameState = () => buildStateSnapshot(playStore.snapshot(), { timestamp: `snapshot ${++states}`, gameplayText: '', currentPage: 1 });
  const snapshots = gameSnapshotsOver({
    playStore, play, run, reads: turnReads, settings: () => live.values.reads, book: readsDeps.book, landing, saveCurrentGameState: saveGameState,
  });
  const port: TurnActionsPort = {
    startValues: () => live.values, saveGameState,
    autosave: () => effects.push(`autosave:${playStore.get('gameStates').length}`),
    drainStatDeltas: () => {}, dropStatDeltas: () => effects.push('dropDeltas'), stopCommandPreview: () => effects.push('stopPreview'),
    // The game's reset empties the narration text.
    resetReveal: () => { effects.push('resetReveal'); setGameplayText(''); },
    voiceOver: async () => {
      effects.push('voiceOver');
      if (options.voiceFails) throw new Error('The voice model is gone');
    },
    prompts,
    reportWeather: () => {}, startWeatherSet: () => live.startWeatherSet, toolScriptSource: snapshots.toolScriptSource, showHostedNotices: () => {},
    mounted: () => gate.mounted,
    // The Save Codec's own restore, as the game's loadGameState runs it.
    restoreState: (state) => {
      effects.push('restoreState');
      if (live.restoreFails) return false;
      writeSlices(playStore, stateSlicesOf(state, game?.world.locations ?? [harbor]), KEPT_ON_TURN_RESTORE);
      return true;
    },
    cancelSceneImage: () => effects.push('cancelSceneImage'),
    redrawOpening: (persona) => (game ? game.newGame.redraw(persona) : live.redraw),
    sendAfterRender: (action, sendOptions) => deferred.push({ action, options: sendOptions }),
  };
  const actions = turnActionsOver({
    playStore, viewStore, play, run, target, book: readsDeps.book, reads: readsDeps, landing: landingDeps, family: landing, transport, port,
  });
  return {
    playStore, viewStore, play, run, actions, landing, live, sent, effects, deferred, drain, transportSettings,
    unmount: () => { gate.mounted = false; },
    on: (listener: (kind: string) => void) => { onSent = listener; },
  };
};
