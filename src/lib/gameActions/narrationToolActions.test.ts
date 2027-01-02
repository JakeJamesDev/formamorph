import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackgroundPassQueue } from '@/lib/backgroundPassQueue/backgroundPassQueue';
import { narrationHash, type TurnMentionReading } from '@/lib/coref/mentionReadings';
import { createGameViewStore } from '@/lib/gameViewState';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import type { PlayWorld } from '@/lib/playReads';
import { startedTurn } from '@/lib/turnPipeline/storedTurn';
import { parseTurnContent } from '@/lib/turnDigest';
import type { ChatMessage, Entity, GameLocation } from '@/types';
import { generateVoiceOver, meetNamedOver, narrationToolsOver, rescanSceneOver, type NarrationToolsPort } from './narrationToolActions';
import { playReadsFrom } from './playReadsFrom';
import { createPlayContext, type PlayInputs } from './playContext';
import { createRunControl } from './runControl';

const harbor: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true };
const market: GameLocation = { id: 'market', name: 'Market' };
const mira: Entity = { id: 'mira', name: 'Mira', locations: ['harbor'], persona: true };
const wenna: Entity = { id: 'wenna', name: 'Wenna', locations: ['harbor'] };
const tam: Entity = { id: 'tam', name: 'Tam', locations: ['market'] };

const world: PlayWorld = {
  traits: [], traitGroups: [], locations: [harbor, market], connections: [],
  playEntities: [mira, wenna, tam], playStats: [], statGroups: [], options: [], items: [], worldOverview: null,
  stats: [], worldPlaceholders: [], placeholderGroups: [], placeholders: [], placeholderOwners: new Map(), dictionaries: [],
};

const NARRATION = 'Wenna waves at Tam.';
const turn = (turnId: string, narration = NARRATION): ChatMessage[] => [
  { role: 'user', content: 'wave' },
  { role: 'assistant', content: JSON.stringify({ turnId, narration }) },
];
const reading: TurnMentionReading = { model: 'small', version: 1, textHash: narrationHash(NARRATION), reading: { mentions: [{ start: 0, end: 5, entityId: 'wenna' }], quotes: [] } };

/** A queue that runs each foreground job at once, as an idle queue does. */
const idleQueue = (): BackgroundPassQueue => ({
  runForeground: async (job: (signal: AbortSignal) => Promise<unknown>, cancel?: AbortSignal) => {
    if (cancel?.aborted) return null;
    return { value: await job(new AbortController().signal) };
  },
} as unknown as BackgroundPassQueue);

const setup = (options: { queue?: BackgroundPassQueue | null; history?: ChatMessage[]; voice?: boolean } = {}) => {
  const playStore = createPlaythroughStore({
    ...emptyPlaythrough(), currentLocation: harbor, isGameStarted: true, personaRef: { source: 'world', entityId: 'mira' },
    fullMessageHistory: options.history ?? turn('t1'), mentionReadings: { t1: reading },
  });
  const viewStore = createGameViewStore();
  const { play, set } = createPlayContext();
  set({
    gameData: {}, libraryPersona: { libraryPersona: null, personaPending: false }, placeholderSession: {}, listRunner: null, listLanding: {},
    passQueue: options.queue === undefined ? idleQueue() : options.queue,
    playWorld: world, playSession: { placeholders: [], rolls: {} }, narrationVerbatimTurns: 1, characterMentions: true,
    sceneSwitches: { timeContext: false, aiClock: false, startWeatherSet: false },
  } as unknown as PlayInputs);
  const run = createRunControl();
  const calls: string[] = [];
  const infos: string[] = [];
  const sent: unknown[] = [];
  const fadeActive = { on: false };
  const port: NarrationToolsPort = {
    mounted: vi.fn(() => true),
    digestRequest: (target) => ({ kind: 'digest', target }) as never,
    diaryRequest: (target) => ({ kind: 'diary', target }) as never,
    regenerateVoice: vi.fn(async (_text, onProgress) => { onProgress({ done: 1, total: 2 }); return options.voice ?? true; }),
    openVoiceModal: () => { calls.push('openVoiceModal'); },
    info: (text) => { infos.push(text); },
    reveal: {
      active: () => fadeActive.on,
      fadePush: () => { calls.push('fadePush'); }, crawlPush: () => { calls.push('crawlPush'); },
      finish: () => { calls.push('finish'); }, reset: () => { calls.push('reset'); },
      isDrained: () => true, drained: async () => {},
    },
    quotes: { begin: () => { calls.push('quotes.begin'); }, update: () => {}, cancel: () => { calls.push('quotes.cancel'); } },
    runTurnTest: (profile) => { calls.push(`runTurnTest:${profile}`); },
  };
  const transport = { sendAiRequest: vi.fn(async (request: unknown) => { sent.push(request); return ' A fresh digest. '; }) };
  const actions = narrationToolsOver({ playStore, viewStore, port, transport, play, run });
  return { playStore, viewStore, run, port, transport, play, calls, infos, sent, actions, fadeActive };
};

afterEach(() => { vi.useRealTimers(); });

describe('mention corrections', () => {
  it('keeps both of two corrections made before a render', () => {
    const { actions, playStore } = setup();
    actions.correctMention({ turnId: 't1', kind: 'mention', start: 0, end: 5, entityId: 'wenna' });
    actions.correctMention({ turnId: 't1', kind: 'mention', start: 15, end: 18, entityId: 'tam' });
    expect(playStore.get('mentionCorrections').t1.corrections.map((c) => c.entityId)).toEqual(['wenna', 'tam']);
  });

  it('adds nothing for a turn with no reading', () => {
    const { actions, playStore } = setup();
    actions.correctMention({ turnId: 'gone', kind: 'mention', start: 0, end: 5, entityId: 'wenna' });
    expect(playStore.get('mentionCorrections')).toEqual({});
  });

  it('lists a turn\'s pick list from the reading it holds now', () => {
    const { actions, playStore, viewStore } = setup();
    viewStore.set('mentionPickBase', new Set(['mira']));
    expect([...actions.pickable('t1')].sort()).toEqual(['mira', 'wenna']);
    playStore.set('mentionReadings', { t1: { ...reading, reading: { mentions: [{ start: 15, end: 18, entityId: 'tam' }], quotes: [] } } });
    expect([...actions.pickable('t1')].sort()).toEqual(['mira', 'tam', 'wenna']);
  });

  it('narrows the pick list to where the player stands now', () => {
    const { actions, playStore } = setup();
    playStore.set('mentionReadings', {});
    playStore.set('currentLocation', market);
    expect([...actions.pickable('t1')]).toContain('tam');
    expect([...actions.pickable('t1')]).not.toContain('wenna');
  });

  it('reads an older page from its saved state, not from where the player stands now', () => {
    const { actions, playStore } = setup({ history: [...turn('t1'), ...turn('t2', 'Nobody speaks.')] });
    playStore.set('mentionReadings', {});
    playStore.set('gameStates', [{ locationId: 'market', entityPositions: {}, genericStates: {}, entityHides: {}, discoveredEntities: [] }] as never);
    const here = [...actions.pickable('t1')];
    expect(here).toContain('tam');
    expect(here).not.toContain('wenna');
  });
});

describe('memory and diary regenerate', () => {
  it('sends the turn\'s digest request and resolves the trimmed reply', async () => {
    const { actions, sent } = setup();
    expect(await actions.onRegenerateMemory('t1', new AbortController().signal)).toBe('A fresh digest.');
    expect(sent).toEqual([expect.objectContaining({ kind: 'digest', target: expect.objectContaining({ turnId: 't1', narration: NARRATION }) })]);
  });

  it('reads the history when the job starts', async () => {
    const { actions, playStore, sent } = setup({ history: [] });
    playStore.set('fullMessageHistory', turn('t1', 'Wenna sits.'));
    await actions.onRegenerateMemory('t1', new AbortController().signal);
    expect(sent).toEqual([expect.objectContaining({ target: expect.objectContaining({ narration: 'Wenna sits.' }) })]);
  });

  it('resolves null for a turn with nothing to summarize, and with no queue', async () => {
    expect(await setup().actions.onRegenerateMemory('gone', new AbortController().signal)).toBeNull();
    expect(await setup({ queue: null }).actions.onRegenerateMemory('t1', new AbortController().signal)).toBeNull();
  });

  it('resolves undefined when the caller cancels first', async () => {
    const { actions } = setup();
    const stop = new AbortController();
    stop.abort();
    expect(await actions.onRegenerateMemory('t1', stop.signal)).toBeUndefined();
  });

  it('resolves null when the view is gone before the reply lands', async () => {
    const { actions, port } = setup();
    vi.mocked(port.mounted).mockReturnValue(false);
    expect(await actions.onRegenerateMemory('t1', new AbortController().signal)).toBeNull();
    expect(await actions.onRegenerateDiary('t1', 'Wenna', new AbortController().signal)).toBeNull();
  });

  it('resolves null when the request fails', async () => {
    const { actions, transport } = setup();
    transport.sendAiRequest.mockRejectedValueOnce(new Error('down'));
    expect(await actions.onRegenerateMemory('t1', new AbortController().signal)).toBeNull();
  });

  it('sends the diary request for the name on the turn', async () => {
    const { actions, sent } = setup();
    expect(await actions.onRegenerateDiary('t1', 'Wenna', new AbortController().signal)).toBe('A fresh digest.');
    expect(sent).toEqual([expect.objectContaining({ kind: 'diary', target: expect.objectContaining({ turnId: 't1', name: 'Wenna' }) })]);
  });

  it('resolves null for a diary on a turn with no narration', async () => {
    const { actions } = setup();
    expect(await actions.onRegenerateDiary('gone', 'Wenna', new AbortController().signal)).toBeNull();
  });
});

describe('read-aloud regenerate', () => {
  it('holds the busy flag and progress while it speaks, and clears both after', async () => {
    const { actions, viewStore, port } = setup();
    const seen: unknown[] = [];
    vi.mocked(port.regenerateVoice).mockImplementationOnce(async (_text, onProgress) => {
      seen.push(viewStore.get('voiceGenerating'), viewStore.get('voiceProgress'));
      onProgress({ done: 1, total: 2 });
      seen.push(viewStore.get('voiceProgress'));
      return true;
    });
    await actions.onRegenerateTTS('Hello');
    expect(seen).toEqual([true, { done: 0, total: 1 }, { done: 1, total: 2 }]);
    expect(viewStore.get('voiceGenerating')).toBe(false);
    expect(viewStore.get('voiceProgress')).toBeNull();
    expect(port.regenerateVoice).toHaveBeenCalledWith('Hello', expect.any(Function));
  });

  it('opens the voice modal when no model is loaded', async () => {
    const { actions, calls } = setup({ voice: false });
    await actions.onRegenerateTTS();
    expect(calls).toEqual(['openVoiceModal']);
  });

  it('clears the busy flag when the voice call throws', async () => {
    const { viewStore, port } = setup();
    vi.mocked(port.regenerateVoice).mockRejectedValueOnce(new Error('boom'));
    await expect(generateVoiceOver({ viewStore, port }, 'x')).rejects.toThrow('boom');
    expect(viewStore.get('voiceGenerating')).toBe(false);
    expect(viewStore.get('voiceProgress')).toBeNull();
  });
});

describe('slash commands', () => {
  it('leaves text that is not a command to the caller', () => {
    const { actions, infos } = setup();
    expect(actions.runSlashCommand('hello there')).toBe(false);
    expect(infos).toEqual([]);
  });

  it('says so for an unknown command and still takes it', () => {
    const { actions, infos } = setup();
    expect(actions.runSlashCommand('/nope')).toBe(true);
    expect(infos).toHaveLength(1);
  });

  it('hands /turn test to the turn with its profile', () => {
    const { actions, calls } = setup();
    expect(actions.runSlashCommand('/turn test burst')).toBe(true);
    expect(calls).toEqual(['runTurnTest:burst']);
  });

  it('names an unknown profile and starts no preview', () => {
    const { actions, infos, viewStore } = setup();
    actions.runSlashCommand('/markdown test warp');
    actions.runSlashCommand('/choices test warp');
    expect(infos).toHaveLength(2);
    expect(viewStore.get('commandPreview')).toBe(false);
  });

  it('starts a markdown preview and stops it on dismiss', () => {
    vi.useFakeTimers();
    const { actions, viewStore, run, calls } = setup();
    actions.runSlashCommand('/markdown test');
    expect(viewStore.get('commandPreview')).toBe(true);
    expect(viewStore.get('commandRunId')).toBe(run.commandRun.current);
    actions.onDismissCommandPreview();
    expect(viewStore.get('commandPreview')).toBe(false);
    expect(viewStore.get('commandChoices')).toBeNull();
    expect(viewStore.get('liveQuotes')).toBeNull();
    expect(run.commandTimer.current).toBeNull();
    expect(calls).toContain('quotes.cancel');
  });

  it('feeds the crawl while the fade path is off', () => {
    vi.useFakeTimers();
    const crawl = setup();
    crawl.actions.runSlashCommand('/markdown test');
    vi.advanceTimersByTime(60_000);
    expect(crawl.calls).toContain('crawlPush');
    expect(crawl.calls).not.toContain('fadePush');
    expect(crawl.calls).toContain('finish');
  });

  it('feeds the fade path whole sentences when it drives narration', () => {
    vi.useFakeTimers();
    const fade = setup();
    fade.fadeActive.on = true;
    fade.actions.runSlashCommand('/markdown test');
    vi.advanceTimersByTime(60_000);
    expect(fade.calls).toContain('fadePush');
    expect(fade.calls).not.toContain('crawlPush');
  });

  it('a stopped run commits nothing into the next one', () => {
    vi.useFakeTimers();
    const { actions, run, calls } = setup();
    actions.runSlashCommand('/markdown test');
    const first = run.commandRun.current;
    actions.runSlashCommand('/markdown test');
    expect(run.commandRun.current).toBeGreaterThan(first);
    vi.advanceTimersByTime(60_000);
    expect(calls.filter((c) => c === 'finish')).toHaveLength(1);
  });

  it('settles the /choices test choices once the narration has played', async () => {
    vi.useFakeTimers();
    const { actions, viewStore } = setup();
    actions.runSlashCommand('/choices test');
    expect(viewStore.get('commandChoices')).toEqual({ list: [], settled: false });
    await vi.advanceTimersByTimeAsync(120_000);
    expect(viewStore.get('commandChoices')?.settled).toBe(true);
    expect(viewStore.get('commandChoices')?.list.length).toBeGreaterThan(0);
  });
});

describe('narration rescan', () => {
  const entities = [wenna, tam];

  it('rebuilds a past page\'s snapshot scene and leaves the live scene alone', () => {
    const history = [...turn('t1'), ...turn('t2', 'Nobody speaks.')];
    const { playStore } = setup({ history });
    playStore.set('visibleEntities', [{ name: 'Mira', revealed: true }]);
    playStore.set('gameStates', [{ visibleEntities: [] }] as never);
    const participants = rescanSceneOver(playStore, { entities, exclusions: {} }, 1, NARRATION);
    expect(participants).toEqual(expect.arrayContaining(['Wenna']));
    expect(playStore.get('gameStates')[0].visibleEntities).not.toEqual([]);
    expect(playStore.get('visibleEntities')).toEqual([{ name: 'Mira', revealed: true }]);
  });

  describe('on a turn with saved ids', () => {
    const played = (turnId: string, narration: string, characterIds: Record<string, string>): ChatMessage[] => [
      { role: 'user', content: 'wave' }, { role: 'assistant', content: JSON.stringify({ turnId, narration, characterIds }) },
    ];
    const idsOf = (history: ChatMessage[]) => history.filter(({ role }) => role === 'assistant').map(({ content }) => parseTurnContent(content)!.characterIds);

    it('saves the ids of the names the edit adds, on the edited turn alone', () => {
      const { playStore } = setup({ history: [...played('t1', 'Rain.', {}), ...played('t2', 'Wind.', {})] });
      expect(rescanSceneOver(playStore, { entities, exclusions: {} }, 1, 'Wenna waves.')).toEqual(['Wenna']);
      expect(idsOf(playStore.get('fullMessageHistory'))).toEqual([{ Wenna: 'wenna' }, {}]);
    });

    it('saves them on a turn that a Stop ended', () => {
      const stopped: ChatMessage[] = [{ role: 'user', content: 'wave' }, { role: 'assistant', content: JSON.stringify(startedTurn('Rain', 't1')) }];
      const { playStore } = setup({ history: stopped });
      rescanSceneOver(playStore, { entities, exclusions: {} }, 1, 'Wenna waves.');
      expect(idsOf(playStore.get('fullMessageHistory'))).toEqual([{ Wenna: 'wenna' }]);
    });

    it('saves none for a character that a later turn introduced, since a re-roll of that turn drops it', () => {
      const nia: Entity = { id: 'nia', name: 'Nia', locations: ['harbor'] };
      const { playStore } = setup({ history: [...played('t1', 'Rain.', {}), ...played('t2', 'Nia waves.', { Nia: 'nia' })] });
      playStore.set('discoveredEntities', [{ entity: nia, locationId: 'harbor', sourceTurnId: 't2' }]);
      expect(rescanSceneOver(playStore, { entities: [...entities, nia], exclusions: {} }, 1, 'Nia waves to Wenna.').sort()).toEqual(['Nia', 'Wenna']);
      expect(idsOf(playStore.get('fullMessageHistory'))).toEqual([{ Wenna: 'wenna' }, { Nia: 'nia' }]);
    });

    it('saves none for a name that two characters have', () => {
      const { playStore } = setup({ history: played('t1', 'Rain.', {}) });
      rescanSceneOver(playStore, { entities: [...entities, { ...tam, id: 'twin', name: 'Wenna' }], exclusions: {} }, 1, 'Wenna waves to Tam.');
      expect(idsOf(playStore.get('fullMessageHistory'))).toEqual([{ Tam: 'tam' }]);
    });

    it('lists a renamed character once, under the name the turn has', () => {
      const { playStore } = setup({ history: played('t1', 'Old Wenna sleeps.', { Mirabel: 'wenna' }) });
      playStore.set('visibleEntities', [{ name: 'Mirabel', revealed: false }]);
      expect(rescanSceneOver(playStore, { entities, exclusions: {} }, 1, 'Wenna waves to Tam.')).toEqual(['Mirabel', 'Tam']);
      expect(playStore.get('visibleEntities').map(({ name }) => name).sort()).toEqual(['Mirabel', 'Tam']);
      expect(idsOf(playStore.get('fullMessageHistory'))).toEqual([{ Mirabel: 'wenna', Tam: 'tam' }]);
    });
  });

  it('the latest page also updates the live scene and meets who the text names here', () => {
    const { actions, playStore } = setup();
    const participants = actions.onRescanNarration(1, 'Wenna waves.');
    expect(participants).toEqual(expect.arrayContaining(['Wenna']));
    expect(playStore.get('visibleEntities').map((e) => e.name)).toContain('Wenna');
    expect(playStore.get('metEntities')).toContain('wenna');
  });

  it('sees a character discovered after binding', () => {
    const { actions, playStore } = setup();
    playStore.set('discoveredEntities', [{ entity: { id: 'nia', name: 'Nia', locations: ['harbor'] }, locationId: 'harbor', sourceTurnId: 't1' }]);
    expect(actions.onRescanNarration(1, 'Nia waves.')).toEqual(['Nia']);
  });

  it('meets who the turn\'s start reading names, not who the store now holds', () => {
    const { playStore, run, play } = setup();
    const start = playReadsFrom(playStore.snapshot(), play, run);
    playStore.set('discoveredEntities', [{ entity: { id: 'nia', name: 'Nia', locations: ['harbor'] }, locationId: 'harbor', sourceTurnId: 't1' }]);
    meetNamedOver({ playStore, play, run }, 'Nia waves.', 'harbor', start);
    expect(playStore.get('metEntities')).not.toContain('nia');
    meetNamedOver({ playStore, play, run }, 'Nia waves.', 'harbor');
    expect(playStore.get('metEntities')).toContain('nia');
  });

  it('meets nobody for an edit to a past page', () => {
    const history = [...turn('t1'), ...turn('t2', 'Nobody speaks.')];
    const { actions, playStore } = setup({ history });
    playStore.set('gameStates', [{ visibleEntities: [] }] as never);
    actions.onRescanNarration(1, 'Wenna waves.');
    expect(playStore.get('metEntities')).toEqual([]);
  });
});
