import { describe, expect, it } from 'vitest';
import { createActionListRunner } from '@/lib/actionListRunner';
import { fakeRunnerPort, recordingHandler } from '@/lib/actionListRunnerFakePort';
import { createGameViewStore } from '@/lib/gameViewState';
import { NO_ENTITY_OFFER } from '@/lib/entityFollowing';
import { personaKey } from '@/lib/personaPick';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import type { PlayWorld } from '@/lib/playReads';
import type { ChatMessage, Entity, GameLocation, Placeholder, Trait, ValuedWorldOption } from '@/types';
import type { TraitCascade } from '@/lib/cascadeReason';
import { phValues } from '@/test/placeholderValues';
import { oneRoutine } from '@/test/routines';
import type { WeatherChange } from '@/lib/weather';
import { clockPanelOver, createClockPanelActions } from './clockPanelActions';
import { createPlayContext, type PlayInputs } from './playContext';
import { createRunControl } from './runControl';

const HERO = '{{ph:hero:world:p1}}';
const hero: Placeholder = { id: 'hero', name: 'hero', values: phValues(['Ada', 'Bea']) };
const brave: Trait = { id: 'brave', name: `${HERO} the Brave`, modifiers: [] };
const harbor: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true };
const market: GameLocation = { id: 'market', name: 'Market' };
/** Locked unless the player holds Brave. */
const vault: GameLocation = { id: 'vault', name: 'Vault', enabledWhen: [{ all: [{ kind: 'trait', id: 'brave' }] }] };
const mira: Entity = { id: 'mira', name: HERO, locations: ['harbor'], persona: true };
const hard: ValuedWorldOption = { id: 'hard', name: 'Hard', type: 'boolean', default: false, shownToPlayer: true, midGame: true };

/** A unique entity who can stand anywhere, so it follows the player wherever they go. */
const wenna: Entity = { id: 'wenna', name: 'Wenna', kind: 'unique', locations: ['harbor'], routines: oneRoutine([{ id: 's', place: 'harbor', weight: 1, schedule: [] }], 'anywhere') };

const world: PlayWorld = {
  traits: [brave], traitGroups: [], locations: [harbor, market, vault], connections: [],
  playEntities: [mira, wenna], playStats: [], statGroups: [], options: [hard], items: [], worldOverview: null,
  stats: [], worldPlaceholders: [hero], placeholderGroups: [], placeholders: [hero], placeholderOwners: new Map(), dictionaries: [],
};

const turns = (count: number): ChatMessage[] =>
  Array.from({ length: count * 2 }, (_, i) => ({ role: i % 2 === 0 ? 'user' : 'assistant', content: `m${i}` }) as ChatMessage);

const setup = (options: { runner?: boolean } = {}) => {
  const playStore = createPlaythroughStore({
    ...emptyPlaythrough(), currentLocation: harbor, isGameStarted: true, gameTime: 8, personaRef: { source: 'world', entityId: 'mira' },
    fullMessageHistory: turns(1), entityPositions: { wenna: 'harbor' }, uniqueStates: { wenna: { startId: 's', lastRun: 8 * 60 } },
  });
  const viewStore = createGameViewStore();
  const fake = fakeRunnerPort();
  for (const kind of ['clock', 'trait', 'option', 'persona', 'travel'] as const) fake.handlers[kind] = recordingHandler(fake.calls, kind) as never;
  const runner = options.runner === false ? null : createActionListRunner(() => fake.port);
  const { play, set } = createPlayContext();
  set({
    gameData: {}, libraryPersona: { libraryPersona: null, personaPending: false }, placeholderSession: {}, listRunner: runner, listLanding: {}, passQueue: null,
    playWorld: world, playSession: { placeholders: [hero], rolls: { world: { hero: 'Ada' } } }, narrationVerbatimTurns: 1, characterMentions: false,
    sceneSwitches: { timeContext: false, aiClock: false, startWeatherSet: false },
  } as unknown as PlayInputs);
  const run = createRunControl();
  const weather: (WeatherChange | null)[] = [];
  const actions = clockPanelOver({ playStore, viewStore, port: { reportWeather: (change) => weather.push(change) }, play, run });
  return { playStore, viewStore, fake, run, weather, actions };
};

const listed = (fake: ReturnType<typeof fakeRunnerPort>) => fake.list().map((entry) => entry.facts);
const logOf = (store: ReturnType<typeof setup>['playStore']) => store.get('logEntries').map((entry) => entry.text);

describe('the clock', () => {
  it('lists a clock edit from the time the store holds', () => {
    const { actions, fake } = setup();
    actions.onSetClock(10);
    expect(listed(fake)).toEqual([{ kind: 'clock', from: 8, to: 10 }]);
  });

  it('lists nothing for the minute the clock already reads', () => {
    const { actions, fake } = setup();
    actions.onSetClock(8);
    expect(fake.list()).toEqual([]);
  });

  it('sees a clock write made after binding', () => {
    const { actions, fake, playStore } = setup();
    playStore.set('gameTime', 12);
    actions.onSetClock(14);
    expect(listed(fake)).toEqual([{ kind: 'clock', from: 12, to: 14 }]);
  });

  it('does nothing while the game has no runner', () => {
    const { actions, fake } = setup({ runner: false });
    actions.onSetClock(10);
    expect(fake.list()).toEqual([]);
  });
});

describe('trait toggles', () => {
  it('lists the switch under the trait name its pins resolve to', () => {
    const { actions, fake } = setup();
    actions.onToggleTrait('brave', true, null, null);
    expect(listed(fake)).toEqual([{ kind: 'trait', trait: { id: 'brave', name: 'Ada the Brave' }, owner: null, enabled: true }]);
  });

  it('names the owner, falling back to its id', () => {
    const { actions, fake } = setup();
    actions.onToggleTrait('brave', false, 'mira', 'Mira');
    actions.onToggleTrait('brave', true, 'tam', null);
    expect(listed(fake).map((facts) => facts.kind === 'trait' && facts.owner)).toEqual([{ id: 'mira', name: 'Mira' }, { id: 'tam', name: 'tam' }]);
  });
});

describe('world options', () => {
  it('lists a change from the value the store holds', () => {
    const { actions, fake } = setup();
    actions.onChangeWorldOption(hard, true);
    expect(listed(fake)).toEqual([expect.objectContaining({ kind: 'option', option: { id: 'hard', name: 'Hard' } })]);
  });

  it('lists nothing for the value already held, and sees a write after binding', () => {
    const { actions, fake, playStore } = setup();
    playStore.set('worldOptionValues', { hard: true });
    actions.onChangeWorldOption(hard, true);
    expect(fake.list()).toEqual([]);
    actions.onChangeWorldOption(hard, false);
    expect(fake.list()).toHaveLength(1);
  });
});

describe('persona', () => {
  it('lists the change from the persona the store holds, and reports that it landed', () => {
    const { actions, fake } = setup();
    expect(actions.onPersonaChange({ source: 'none' }, null)).toBe(true);
    expect(listed(fake)).toEqual([expect.objectContaining({
      kind: 'persona', from: { id: personaKey({ source: 'world', entityId: 'mira' }), name: 'Ada' }, to: { id: personaKey({ source: 'none' }), name: null },
    })]);
  });

  it('reports no move while the runner refuses', () => {
    const { actions, fake } = setup();
    fake.flags.aiRuns = true;
    expect(actions.onPersonaChange({ source: 'none' }, null)).toBe(false);
  });

  it('reports no move without a runner', () => {
    expect(setup({ runner: false }).actions.onPersonaChange({ source: 'none' }, null)).toBe(false);
  });
});

describe('the trait cascade', () => {
  it('clears the banner in the store', () => {
    const { actions, playStore } = setup();
    playStore.set('traitCascade', { off: ['brave'], because: {} } as unknown as TraitCascade);
    actions.onDismissTraitCascade();
    expect(playStore.get('traitCascade')).toBeNull();
  });
});

describe('the location offer', () => {
  it('moves the player, logs the move and clears the offer', () => {
    const { actions, playStore, viewStore, weather } = setup();
    viewStore.set('suggestedLocation', market);
    actions.goToSuggestedLocation();
    expect(playStore.get('currentLocation')).toBe(market);
    expect(logOf(playStore)).toHaveLength(1);
    expect(logOf(playStore)[0]).toContain('Market');
    expect(viewStore.get('suggestedLocation')).toBeNull();
    expect(weather).toHaveLength(1);
  });

  it('does nothing when no offer stands', () => {
    const { actions, playStore, weather } = setup();
    actions.goToSuggestedLocation();
    expect(playStore.get('currentLocation')).toBe(harbor);
    expect(weather).toEqual([]);
  });

  it('drops an offer whose place locked since, and stays put', () => {
    const { actions, playStore, viewStore, weather } = setup();
    viewStore.set('suggestedLocation', vault);
    actions.goToSuggestedLocation();
    expect(playStore.get('currentLocation')).toBe(harbor);
    expect(viewStore.get('suggestedLocation')).toBeNull();
    expect(logOf(playStore)).toEqual([]);
    expect(weather).toEqual([]);
  });

  it('opens a place the store unlocked after binding', () => {
    const { actions, playStore, viewStore } = setup();
    playStore.set('globalTraits', [brave]);
    viewStore.set('suggestedLocation', vault);
    actions.goToSuggestedLocation();
    expect(playStore.get('currentLocation')).toBe(vault);
  });

  it('hands a turn awaiting its reply the destination, and keeps the offer for the turn', () => {
    const { actions, playStore, viewStore } = setup();
    playStore.set('earlyGo', { pending: true });
    viewStore.set('suggestedLocation', market);
    actions.goToSuggestedLocation();
    expect(playStore.get('earlyGo')).toEqual({ pending: true, to: market });
    expect(playStore.get('currentLocation')).toBe(market);
    expect(viewStore.get('suggestedLocation')).toBeNull();
  });

  it('keeps the entity offer for the turn when a turn awaits its reply', () => {
    const { actions, playStore, viewStore, run } = setup();
    const offer = { comeAlong: ['wenna'] };
    run.entityOffer.current = offer;
    playStore.set('earlyGo', { pending: true });
    viewStore.set('suggestedLocation', market);
    actions.goToSuggestedLocation();
    expect(run.entityOffer.current).toBe(offer);
  });

  it('brings an offered follower along and spends the offer', () => {
    const { actions, playStore, viewStore, run } = setup();
    run.entityOffer.current = { comeAlong: ['wenna'] };
    viewStore.set('suggestedLocation', market);
    actions.goToSuggestedLocation();
    expect(playStore.get('uniqueStates').wenna?.follow).toEqual({ mode: 'following' });
    expect(playStore.get('entityPositions').wenna).toBe('market');
    expect(run.entityOffer.current).toBe(NO_ENTITY_OFFER);
  });

  it('starts no following without an offer', () => {
    const { actions, playStore, viewStore } = setup();
    viewStore.set('suggestedLocation', market);
    actions.goToSuggestedLocation();
    expect(playStore.get('uniqueStates').wenna?.follow).toBeUndefined();
  });

  it('leaves a hidden offered entity behind', () => {
    const { actions, playStore, viewStore, run } = setup();
    playStore.set('entityHides', { wenna: 'harbor' });
    run.entityOffer.current = { comeAlong: ['wenna'] };
    viewStore.set('suggestedLocation', market);
    actions.goToSuggestedLocation();
    expect(playStore.get('uniqueStates').wenna?.follow).toBeUndefined();
  });

  it('clears the offer and its entities on dismiss', () => {
    const { actions, viewStore, run, playStore } = setup();
    run.entityOffer.current = { comeAlong: ['mira'] };
    viewStore.set('suggestedLocation', market);
    actions.dismissSuggestedLocation();
    expect(viewStore.get('suggestedLocation')).toBeNull();
    expect(run.entityOffer.current).toBe(NO_ENTITY_OFFER);
    expect(playStore.get('currentLocation')).toBe(harbor);
  });
});

describe('the Action List tray', () => {
  it('undoes the newest listed action through the runner', () => {
    const { actions, fake } = setup();
    fake.handlers.clock = recordingHandler(fake.calls, 'clock', { extras: true }) as never;
    actions.onSetClock(10);
    actions.undoNewestAction();
    expect(fake.calls).toContain('undo:clock');
    expect(fake.list()).toEqual([]);
  });

  it('does nothing on undo without a runner', () => {
    expect(() => setup({ runner: false }).actions.undoNewestAction()).not.toThrow();
  });

  it('flips the hidden flag of one entry in the store', () => {
    const { actions, playStore } = setup();
    const entry = (id: string) => ({ id, facts: { kind: 'clock' as const, from: 1, to: 2 }, count: 1, hidden: false, snapshots: [] });
    playStore.set('actionList', [entry('a'), entry('b')]);
    actions.toggleActionHidden('b');
    expect(playStore.get('actionList').map((e) => e.hidden)).toEqual([false, true]);
    actions.toggleActionHidden('b');
    expect(playStore.get('actionList').map((e) => e.hidden)).toEqual([false, false]);
  });
});

describe('the delegating family', () => {
  it('reaches the bodies through the latest handlers', () => {
    const { actions, playStore } = setup();
    playStore.set('traitCascade', { off: [], because: {} } as unknown as TraitCascade);
    createClockPanelActions(() => actions).onDismissTraitCascade();
    expect(playStore.get('traitCascade')).toBeNull();
  });
});
