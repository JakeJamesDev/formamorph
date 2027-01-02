import { describe, expect, it } from 'vitest';
import type { AiEndpointTarget, AiSettingsSnapshot } from '@/lib/aiRequest/aiRequestSpec';
import { defaultEndpointSamplerOverrides } from '@/lib/endpointSamplers';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import type { PlayState, PlayWorld } from '@/lib/playReads';
import { readValue } from '@/lib/promptValues';
import type { ChatMessage, Dictionary, Effect, Entity, EntityStart, GameLocation, Item, PlayerStat, Skill, Stat, WorldOverview } from '@/types';
import { oneRoutine } from '@/test/routines';
import { createPlayContext, type PlayInputs } from './playContext';
import { createRunControl } from './runControl';
import { createTurnReadBook, turnReadsOver, type TurnReadSettings } from './turnReads';

const harbor: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true };
const market: GameLocation = { id: 'market', name: 'Market' };

// The reads take only the name and the prompt overrides of a world overview.
const overview = (promptOverrides: WorldOverview['promptOverrides'] = {}) => ({ name: 'Test', promptOverrides }) as unknown as WorldOverview;

const worldWith = (worldOverview: WorldOverview, dictionaries: Dictionary[] = []): PlayWorld => ({
  traits: [], traitGroups: [], locations: [harbor, market], connections: [], playEntities: [], playStats: [], statGroups: [], options: [],
  items: [], worldOverview, stats: [], worldPlaceholders: [], placeholderGroups: [], placeholders: [], placeholderOwners: new Map(), dictionaries,
});

const turn = (n: number): ChatMessage[] => [
  { role: 'user', content: `action ${n}` },
  { role: 'assistant', content: JSON.stringify({ narration: `narration ${n}`, turnId: `t${n}` }) },
];

/** A local endpoint with `contextWindow` tokens. */
const endpoint = (contextWindow: number): AiEndpointTarget => ({
  endpointId: 'local', url: 'http://localhost:1/v1', apiToken: '', model: 'm', maxTokens: 400, contextWindow,
  localEngine: false, samplerOverrides: defaultEndpointSamplerOverrides(), reasoning: UNKNOWN_REASONING_CAPABILITY,
}) as AiEndpointTarget;

const aiSnapshot: AiSettingsSnapshot = {
  resolveTarget: () => endpoint(32000), thinkingMode: 'off', reasoningEffort: 'auto', reasoningEngaged: true,
  promptReasoning: {}, promptReasoningBudget: {}, promptSamplers: {}, promptMaxOutput: {}, genTemperature: 0.9,
  genRepetitionPenalty: 1.1, genTopP: 0.95, genTopK: 40, genMinP: 0.05, paragraphLimit: 'none', disableThinking: false,
};

// The settings fields the reads take; the rest stay unread.
const settingsOf = (over: Record<string, unknown> = {}) => ({
  memoryDigests: false, narrationVerbatimTurns: 4, stripLinksAndImages: false, recapUserPrompt: 'RECAP', limitMemories: false,
  memoryLimit: 0, memoryPriority: 0, sceneRecall: false, timeContext: false, nowLinePrompt: '', rehydrateUserPrompt: '',
  choicesPrompt: 'PRESET CHOICES', statUpdatesPrompt: 'PRESET STATS', statTextPrompts: {},
  resolveEndpointForKind: () => endpoint(32000),
  ...over,
}) as unknown as TurnReadSettings['settings'];

const setup = (options: { world?: WorldOverview; history?: ChatMessage[]; books?: Dictionary[] } = {}) => {
  const playStore = createPlaythroughStore({
    ...emptyPlaythrough(), currentLocation: harbor, isGameStarted: true, fullMessageHistory: options.history ?? [...turn(1), ...turn(2)],
  });
  const { play, set } = createPlayContext();
  // The reads take only the play world, the session, the persona and the switches; the rest stay unread.
  const inputs = (playWorld: PlayWorld) => ({
    gameData: {}, libraryPersona: { libraryPersona: null, personaPending: false }, placeholderSession: {}, listRunner: null, listLanding: {},
    passQueue: null, playWorld, playSession: { placeholders: [], rolls: {} }, narrationVerbatimTurns: 4,
    characterMentions: false, sceneSwitches: { timeContext: false, aiClock: false, startWeatherSet: false },
  }) as unknown as PlayInputs;
  set(inputs(worldWith(options.world ?? overview(), options.books)));
  const port = {
    current: { settings: settingsOf(), aiSnapshot, declinedWorldPrompts: false, imageAttachments: false },
  };
  const reads = turnReadsOver({
    playStore, play, run: createRunControl(), target: () => playStore.snapshot(), book: createTurnReadBook(),
    port: { settings: () => port.current, openingCue: () => 'CUE' },
  });
  return { playStore, port, reads, setWorld: (world: PlayWorld) => set(inputs(world)) };
};

/** A world with a played hero, one character at each place, and something for every part of the turn. */
const fullWorld = (): PlayWorld => {
  const at = (place: string): EntityStart => ({ id: `at-${place}`, place, weight: 1, schedule: [] });
  const person = (id: string, name: string, place: string): Entity =>
    ({ id, name, kind: 'unique', locations: [place], routines: oneRoutine([at(place)], 'anywhere') });
  const calm = { id: 'calm', name: 'Calm', value: 5, min: 0, max: 10 } as Stat;
  const bell: Item = { id: 'bell', name: 'Brass Bell', equipRequires: [], modifiers: [{ id: 'm', kind: 'stat', statId: 'calm', facet: 'value', amount: 1, when: 'owned' }] };
  const chill: Effect = { id: 'chill', name: 'Chill', description: 'Cold to the bone.', duration: { kind: 'permanent' }, modifiers: [] } as unknown as Effect;
  const ring: Skill = { id: 'ring', name: 'Ring', description: '', target: 'self', rows: [{ id: 'r', kind: 'stat', statId: 'calm', facet: 'value', amount: 2 }] } as unknown as Skill;
  return {
    ...worldWith(overview()), items: [bell], effects: [chill], skills: [ring], playStats: [calm],
    playEntities: [{ ...person('hero', 'Aria', 'harbor'), skills: ['ring'] }, person('wren', 'Wren', 'harbor'), person('bram', 'Bram', 'market')],
    bodies: [{ id: 'body', name: 'Body', entries: [], backdrop: { kind: 'none' }, aspect: 1 }] as unknown as PlayWorld['bodies'],
    slots: [{ id: 's1', name: 'Left Claw' }, { id: 's2', name: 'Tail' }],
  };
};

const texts = (messages: ChatMessage[]) => messages.map((message) => message.content);

describe('the history trim', () => {
  it('sends the turns of the state it is given', () => {
    const { reads, playStore } = setup();
    const { messages } = reads.trimmedHistory(playStore.snapshot());
    expect(texts(messages)).toEqual(['action 1', 'narration 1', 'action 2', 'narration 2']);
  });

  it('keeps a turn start state after the store moves on', () => {
    const { reads, playStore } = setup();
    const start = playStore.snapshot();
    playStore.set('fullMessageHistory', [...start.fullMessageHistory, ...turn(3)]);
    expect(texts(reads.trimmedHistory(start).messages)).not.toContain('action 3');
    expect(texts(reads.trimmedHistory(playStore.snapshot()).messages)).toContain('action 3');
  });

  it('leads with the player notes of the state it reads', () => {
    const { reads, playStore } = setup();
    playStore.set('memoryNotes', [{ id: 'n1', text: 'The lighthouse is lit.', anchorTurn: 1 }]);
    const { messages } = reads.trimmedHistory(playStore.snapshot());
    expect(texts(messages).slice(0, 2)).toEqual(['RECAP', 'The lighthouse is lit.']);
  });

  it('records the band in the store only for the live call', () => {
    const { reads, playStore, port } = setup({ history: [...turn(1), ...turn(2), ...turn(3)] });
    port.current = { ...port.current, settings: settingsOf({ memoryDigests: true, narrationVerbatimTurns: 1 }) };
    const before = playStore.get('contextMemoryIds');
    reads.trimmedHistory(playStore.snapshot());
    expect(playStore.get('contextMemoryIds')).toBe(before);
    reads.trimmedHistory(playStore.snapshot(), 0, 'look', null, null, true);
    expect(playStore.get('contextMemoryIds')).not.toBe(before);
  });

  it('reads the settings when it runs', () => {
    const { reads, playStore, port } = setup();
    const roomy = reads.trimmedHistory(playStore.snapshot()).messages.length;
    port.current = { ...port.current, settings: settingsOf({ resolveEndpointForKind: () => endpoint(600) }) };
    expect(reads.trimmedHistory(playStore.snapshot()).messages.length).toBeLessThan(roomy);
  });
});

describe('the prompt build', () => {
  it("sends the world's own choices prompt until the player declines it", () => {
    const { reads, port } = setup({ world: overview({ choicesPrompt: 'WORLD CHOICES' }) });
    expect(reads.turnPrompts().choices).toBe('WORLD CHOICES');
    port.current = { ...port.current, declinedWorldPrompts: true };
    expect(reads.turnPrompts().choices).toBe('PRESET CHOICES');
  });

  it('sends the Item Pick prompts as the player edited them', () => {
    const { reads, port } = setup();
    port.current = { ...port.current, settings: settingsOf({ itemPickPrompt: 'EDITED PICK', itemPickUserPrompt: 'EDITED PICK USER' }) };
    expect(reads.turnPrompts()).toMatchObject({ itemPick: 'EDITED PICK', itemPickUser: 'EDITED PICK USER' });
  });

  it('sends each planning message and the Diary message from its own field', () => {
    const { reads, port } = setup();
    port.current = {
      ...port.current,
      settings: settingsOf({ thinkingUserPrompt: 'PLAN', characterUserPrompt: 'ACT', storyboardUserPrompt: 'ORDER', diaryUserPrompt: 'RECALL' }),
    };
    expect(reads.turnPrompts()).toMatchObject({ thinkingUser: 'PLAN', characterUser: 'ACT', storyboardUser: 'ORDER', diaryUser: 'RECALL' });
  });

  it("reads the world's current lore for a state it read before", () => {
    const book = (value: string): Dictionary => ({ id: 'b1', name: 'Book', entries: [{ id: 'e1', name: 'Bell', key: ['bell'], value }] });
    const { reads, playStore, setWorld } = setup({ books: [book('The bell is silent.')] });
    playStore.set('runtimeDictionaries', [book('The bell is silent.')]);
    const at = playStore.snapshot();
    expect(reads.turnLore(at, null, null).map((entry) => entry.value)).toEqual(['The bell is silent.']);
    setWorld(worldWith(overview(), [book('The bell rings.')]));
    expect(reads.turnLore(at, null, null).map((entry) => entry.value)).toEqual(['The bell rings.']);
  });

  it('builds the context values from the store when they run', () => {
    const { reads, playStore } = setup();
    expect(readValue(reads.contextValues(), '<LOCATION>')).toContain('Harbor');
    playStore.set('currentLocation', market);
    expect(readValue(reads.contextValues(), '<LOCATION>')).toContain('Market');
  });
});

describe('the turn the previews draw', () => {
  const played = () => {
    const game = setup();
    game.setWorld(fullWorld());
    const { playStore } = game;
    playStore.set('personaRef', { source: 'world', entityId: 'hero' });
    playStore.set('globalStats', [{ id: 'calm', name: 'Calm', value: 5, min: 0, max: 10 } as PlayerStat]);
    playStore.set('entityPositions', { wren: 'harbor', bram: 'market' });
    playStore.set('weather', 'snow');
    playStore.set('itemInstances', [{ id: 'i1', item: { kind: 'item', itemId: 'bell' }, where: { kind: 'you' }, quantity: 1, visibility: 'visible' }]);
    playStore.set('modifiers', { hero: [{ copyId: 'c1', origin: { kind: 'effect', effectId: 'chill' }, startedAt: 0, values: {} }] });
    return game;
  };

  it('reads each part from the game', () => {
    const turn = played().reads.previewTurn();
    expect(turn.slots).toEqual(['Left Claw', 'Tail']);
    expect(turn.weather.current).toBe('snow');
    expect(turn.statItems).toEqual(['Brass Bell']);
    expect(turn.heldEffects).toContain('Chill');
    expect(turn.skills.map(({ rows }) => rows.map((row) => row.name))).toEqual([['Ring']]);
    expect(turn.skillStats).not.toEqual([]);
    expect(turn.statRequest.targets).not.toEqual([]);
    expect(turn.present.map(({ entity }) => entity.name)).toEqual(['Wren']);
    expect(turn.moves.map(({ name }) => name)).toEqual(['Wren']);
  });

  it('follows the player to another place', () => {
    const { playStore, reads } = played();
    playStore.set('currentLocation', market);
    expect(reads.previewTurn().present.map(({ entity }) => entity.name)).toEqual(['Bram']);
  });

  it('leaves out a queued Skill, which has no result to tell yet', () => {
    const { playStore, reads } = played();
    const facts = { kind: 'skill', user: { kind: 'you' }, skill: { id: 'ring', name: 'Ring' } };
    const entry = (id: string, over = {}) => ({ id, facts: { ...facts, ...over }, count: 1, snapshots: [] });
    playStore.set('actionList', [entry('w1'), entry('u1', { outcome: 'hit' })] as unknown as PlayState['actionList']);
    expect(reads.previewTurn().toldActions.map((told) => told.facts)).toEqual([{ ...facts, outcome: 'hit' }]);
  });

  it('asks a runtime character to move only while the scene list holds it', () => {
    const { playStore, reads } = played();
    const pip = { id: 'pip', name: 'Pip', kind: 'unique', locations: ['harbor'], routines: oneRoutine([{ id: 'at-pip', place: 'harbor', weight: 1, schedule: [] }], 'anywhere') } as Entity;
    playStore.set('discoveredEntities', [{ entity: pip, locationId: 'harbor', sourceTurnId: 't1' }]);
    playStore.set('entityPositions', { wren: 'harbor', bram: 'market', pip: 'harbor' });
    const asked = (entities: string[]) => {
      playStore.set('fullMessageHistory', [{ role: 'assistant', content: JSON.stringify({ narration: 'n', turnId: 't1', entities }) }]);
      return reads.previewTurn().moves.map(({ name }) => name);
    };
    expect(asked(['Pip'])).toEqual(['Wren', 'Pip']);
    expect(asked(['Wren'])).toEqual(['Wren']);
  });

  it('names no rolled Skill effects when the Skill Updates prompt is empty', () => {
    const { port, reads } = played();
    port.current = { ...port.current, settings: settingsOf({ skillUsesPrompt: '' }) };
    expect(reads.previewTurn().skillStats).toEqual([]);
  });

  it('asks for the JSON shape on an endpoint that refused JSON, and shows the live stat values', () => {
    const { port, playStore, reads } = played();
    const refused = { ...endpoint(32000), reasoning: { ...UNKNOWN_REASONING_CAPABILITY, structuredOutput: false } };
    port.current = { ...port.current, settings: settingsOf({ resolveEndpointForKind: () => refused }) };
    const { statRequest } = reads.previewTurn();
    expect(statRequest.textPass).toBeFalsy();
    const sent = reads.statRequestFor(playStore.snapshot(), [], [], {});
    expect(sent.textPass).toBe(true);
    expect(readValue(statRequest.context, '<STATS DESCRIPTION>')).toContain('Calm');
  });
});
