import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NewGamePicks } from '@/lib/newGamePicks';
import { emptyPlaythrough, type PlaythroughState } from '@/lib/playthroughState';
import { OPENING_STAND_IN } from '@/lib/turnPipeline/turnPasses';
import { harborWorld } from '@/test/harborWorld';
import { newGameHost } from '@/test/newGameStart/harness';
import { compareSides, renumberIds, storedRecording } from '@/test/newGameStart/recording';
import { NEW_GAME_SETUPS } from '@/test/newGameStart/setups';
import { oneRoutine } from '@/test/routines';
import { FULL_PLAYTHROUGH, playedStates } from '@/test/saveFixtures/playthroughs';
import type { Entity, GameLocation, GameState, Opening, World } from '@/types';
import type { RunControl } from './runControl';

afterEach(() => { vi.restoreAllMocks(); });

const setupNamed = (name: string) => NEW_GAME_SETUPS.find((setup) => setup.name === name)!;

const action = (id: string, over: Partial<Opening> = {}): Opening => ({ id, text: `Opening ${id}.`, kind: 'action', ...over });
const start = (id: string, over: Partial<GameLocation> = {}): GameLocation => ({ id, name: id, isStarting: true, ...over });
const withOpenings = (openings: Opening[], over: Partial<World> = {}): World =>
  ({ ...harborWorld(), ...over, worldOverview: { ...harborWorld().worldOverview, openings } });
/** `world` with a weather that can change. */
const withWeather = (world: World): World =>
  ({ ...world, worldOverview: { ...world.worldOverview, weather: { allowed: ['clear', 'rain'] } } });

/** The run-control handles a start writes. */
const handlesOf = ({ newGameStart, newPlaythrough, entityOffer, openingSession }: RunControl) =>
  [newGameStart, newPlaythrough, entityOffer, openingSession].map((handle) => handle.current);

describe('the state a new game leaves, with no view mounted', () => {
  const cases = NEW_GAME_SETUPS.flatMap((setup) => setup.randoms.map((random) => ({ name: setup.name, random, setup })));

  it.each(cases)('$name at random $random', ({ setup, random }) => {
    vi.spyOn(Math, 'random').mockReturnValue(random);
    const host = newGameHost(setup.world, { random: () => random, followerBook: true });
    host.newGame.start(setup.picks);
    const { actual, expected } = compareSides(host.recording(), storedRecording(setup.name, random), 'unmounted');
    expect(actual).toEqual(expected);
  });
});

describe('the start', () => {
  it('replaces the store once, so a subscriber sees the whole start and nothing before it', () => {
    // The rainy row is drawn, and rain turns a trait on: the first settle and the second differ.
    const { world, picks } = setupNamed('openingTurnsTraitOn');
    const host = newGameHost(world, { random: () => 0 });
    const seen: PlaythroughState[] = [];
    host.playStore.subscribe(() => { seen.push(host.playStore.snapshot()); });
    host.newGame.start(picks);
    expect(seen).toEqual([host.playStore.snapshot()]);
    expect(seen[0].globalTraits.map((t) => t.id)).toEqual(['soaked']);
  });

  it('empties every slice an earlier game left, and drops its open draft', () => {
    const { rollbackStates, actionList, sentActions } = playedStates(FULL_PLAYTHROUGH, { gameTime: 90 } as GameState);
    const played = Object.fromEntries(Object.entries(FULL_PLAYTHROUGH).filter(([key]) => key in emptyPlaythrough()));
    const chips = { global: { grit: 1 }, entities: {} };
    const held = {
      ...emptyPlaythrough(), ...played, gameStates: rollbackStates, actionList, sentActions, carriedSupporterCopy: { worldId: 'w' },
      contextMemoryIds: ['turn-1'], rehydratedMemoryIds: ['turn-1'], itemRedos: { lamp: [] }, isWaitingForAI: true, heldWrites: { minutes: 5 },
      heldChanges: { pins: [], untouched: [], names: ['oath'] }, statDeltas: { recent: chips, fading: true, held: chips, draining: chips },
      beforeBoxShare: { grit: 1 }, traitCascade: { rows: [] }, effectTime: 90, runtimeCharacterIds: ['runtime-kit'],
      earlyGo: { pending: true },
    } as unknown as PlaythroughState;
    const clean = newGameHost(harborWorld());
    clean.newGame.start({});
    const expected = clean.playStore.snapshot();
    // Each slice holds something the start must take away, so none passes by being empty before it.
    for (const key of Object.keys(expected) as (keyof PlaythroughState)[]) expect(held[key], key).not.toEqual(expected[key]);

    const host = newGameHost(harborWorld(), { held });
    host.viewStore.set('selectedEntityId', 'wren');
    host.viewStore.set('entityImageIndex', { wren: 1 });
    host.viewStore.set('locationImageIndex', { pier: 1 });
    const draft = host.playStore.draft();
    draft.set('gameTime', 120);
    host.newGame.start({});
    expect(draft.isOpen()).toBe(false);
    expect(renumberIds(host.recording())).toEqual(renumberIds(clean.recording()));
  });

  describe('on a throw before the state is whole', () => {
    const faults: { at: string; world?: World; picks?: NewGamePicks; break: (host: ReturnType<typeof newGameHost>, draws: { fail: boolean; made: number }) => void }[] = [
      { at: 'the first fold', break: (host) => { host.reads.world = () => { throw new Error('fault'); } } },
      {
        at: 'the second fold',
        world: withOpenings([action('a'), action('b')]),
        // A chosen location draws nothing, so the first draw is the Opening's, and the next world read is the second fold's.
        picks: { locationId: 'harbor' },
        break: (host, draws) => {
          const { world } = host.reads;
          host.reads.world = () => { if (draws.made) throw new Error('fault'); return world(); };
        },
      },
      { at: 'the starting location draw', world: { ...harborWorld(), locations: [start('a'), start('b')] }, break: (_host, draws) => { draws.fail = true; } },
      { at: 'the Opening draw', world: withOpenings([action('a'), action('b')]), break: (_host, draws) => { draws.fail = true; } },
    ];

    it.each(faults)('leaves the stores, the run handles, the placeholder session and the port alone: $at', ({ world = harborWorld(), picks = {}, break: fault }) => {
      const draws = { fail: false, made: 0 };
      const host = newGameHost(world, { random: () => { draws.made += 1; if (draws.fail) throw new Error('fault'); return 0; } });
      host.playStore.set('gameTime', 40);
      host.viewStore.set('playerInput', 'I wait.');
      const before = [host.playStore.getSnapshot(), host.viewStore.getSnapshot()];
      const handles = handlesOf(host.run);
      fault(host, draws);
      expect(() => host.newGame.start(picks)).toThrow('fault');
      expect([host.playStore.getSnapshot(), host.viewStore.getSnapshot()].map((state, i) => state === before[i])).toEqual([true, true]);
      expect(handlesOf(host.run).map((handle, i) => handle === handles[i])).toEqual([true, true, true, true]);
      expect(host.effects).toEqual([]);
    });
  });

  it('rebases the dots before the replace, then draws the library rolls and clears the weather in the same task', () => {
    const { world, picks } = setupNamed('libraryCharactersAndBooks');
    const host = newGameHost(world);
    host.playStore.subscribe(() => { host.effects.push('replace'); });
    host.newGame.start(picks);
    expect(host.effects).toEqual([
      'rebaseDots', 'endPassSession', 'replace', 'setPersona none', 'setLibraryAdditions odette tide-book', 'startWeatherSet true',
      'clearWeatherChange', 'sendAfterRender',
    ]);
  });

  it('hands an Opening Narration to the port resolved, and leaves the box empty', () => {
    const host = newGameHost(setupNamed('openingNarration').world);
    host.newGame.start({});
    expect(host.recording().send).toEqual({ action: OPENING_STAND_IN, writtenNarration: expect.stringMatching(/^The (white|black|speckled) gull cries\.$/) });
    expect(host.viewStore.get('playerInput')).toBe('');
  });

  it('fills the box with an Opening Action, and sends nothing', () => {
    const host = newGameHost(setupNamed('openingAction').world);
    host.newGame.start({});
    expect(host.viewStore.get('playerInput')).toBe('I step off the ferry.');
    expect(host.effects).not.toContain('sendAfterRender');
  });

  it("writes page one with the values the session drew for an added character, before a render shows them", () => {
    const { world, picks } = setupNamed('libraryCharactersAndBooks');
    let draws = 0;
    // Uneven draws, so a value drawn a second time for the text would often differ from the session's.
    vi.spyOn(Math, 'random').mockImplementation(() => ((draws++ * 7) % 10) / 10);
    for (let game = 0; game < 10; game++) {
      const host = newGameHost(world);
      host.newGame.start(picks);
      const { world: rolled } = host.sessionRolls();
      const satchel = Object.entries(rolled ?? {}).find(([key]) => key.includes('satchel'))![1];
      expect(host.recording().send!.writtenNarration).toContain(`her ${satchel.replace(/^satchel-/, '')} satchel`);
    }
  });

  it('sets the run handles, over those an earlier game left', () => {
    const { world, picks } = setupNamed('startingLocationOwnOpening');
    const host = newGameHost(world);
    host.run.entityOffer.current = { comeAlong: [{ id: 'wren' }] } as unknown as RunControl['entityOffer']['current'];
    host.run.openingSession.current = { drawn: null, shown: ['old'], cue: { opening: action('old'), ownerId: null }, startLocationId: 'pier' };
    host.newGame.start(picks);
    const [started, newPlaythrough, offer, session] = handlesOf(host.run);
    expect(started).toMatchObject({ picks });
    expect(newPlaythrough).toBe(true);
    expect(offer).toEqual({ comeAlong: [] });
    expect(session).toEqual({
      drawn: { opening: world.locations[0].openings![0], ownerId: null }, shown: [expect.stringContaining('h1')], cue: null, startLocationId: 'harbor',
    });
  });

  it('starts in a location the gates turn off, by its resolved name, when no location is open', () => {
    const { world } = setupNamed('openingNarration');
    const never = [{ all: [{ kind: 'trait' as const, id: 'never' }] }];
    const host = newGameHost({ ...world, locations: [start('dock', { name: 'The {{ph:gull:world:dock}} dock', enabledWhen: never })] });
    host.newGame.start({});
    expect(host.playStore.get('currentLocation')).toMatchObject({ id: 'dock', name: expect.stringMatching(/^The (white|black|speckled) dock$/) });
  });

  it('reads the values Enter World rolled, in the opening text, the log, the location and a pin', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const gull = (at: string) => `{{ph:gull:world:${at}}}`;
    const { world } = setupNamed('openingNarration');
    const host = newGameHost({
      ...withOpenings([action('a', { text: `A ${gull('a')} gull lands by the {{ph:flag:world:a}} flag.` })]),
      locations: [start('dock', { name: `The ${gull('dock')} dock` })],
      traits: [{ id: 'keen', name: `Keen ${gull('keen')} eye`, modifiers: [], placeholderPins: [{ placeholderId: 'flag', value: gull('pin') }] }],
      placeholders: [...world.placeholders!, { id: 'flag', name: 'flag', values: [{ id: 'f1', text: 'plain' }] }],
    }, { rolls: { world: { gull: 'speckled' }, unique: {} } });
    host.newGame.start({ traits: ['keen'] });
    expect(host.viewStore.get('playerInput')).toBe('A speckled gull lands by the speckled flag.');
    expect(host.playStore.get('currentLocation')?.name).toBe('The speckled dock');
    expect(host.playStore.get('logEntries').map((entry) => entry.text)).toEqual([
      expect.stringContaining('Keen speckled eye'), expect.stringContaining('The speckled dock'),
    ]);
  });

  it('lets a rolled value outpin a value a starting trait holds, when the rolled placeholder is listed later', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { world } = setupNamed('openingNarration');
    const host = newGameHost({
      ...withOpenings([action('a', { text: 'The {{ph:flag:world:a}} flag flies.' })]),
      traits: [{ id: 'stormborn', name: 'Stormborn', modifiers: [], placeholderPins: [{ placeholderId: 'wind', value: 'gale' }] }],
      placeholders: [
        ...world.placeholders!,
        { id: 'wind', name: 'wind', values: [{ id: 'w1', text: 'calm' }, { id: 'w2', text: 'gale', pins: [{ placeholderId: 'flag', value: 'gray' }] }] },
        { id: 'tide', name: 'tide', values: [{ id: 't1', text: 'low' }, { id: 't2', text: 'high', pins: [{ placeholderId: 'flag', value: 'red' }] }] },
        { id: 'flag', name: 'flag', values: [{ id: 'f1', text: 'plain' }, { id: 'f2', text: 'torn' }] },
      ],
    }, { rolls: { world: { wind: 'calm', tide: 'high' }, unique: {} } });
    host.newGame.start({ traits: ['stormborn'] });
    expect(host.viewStore.get('playerInput')).toBe('The red flag flies.');
  });

  it('marks an authored start weather, and leaves an unauthored one to page one', () => {
    const marked = (weather?: Opening['weather']) => {
      const host = newGameHost(withWeather(withOpenings([action('a', { weather })])));
      host.newGame.start({});
      return host.effects.filter((effect) => effect.startsWith('startWeatherSet'));
    };
    expect(marked('rain')).toEqual(['startWeatherSet true']);
    expect(marked()).toEqual(['startWeatherSet false']);
  });

  describe('the random source', () => {
    const roamer: Entity = {
      id: 'roamer', name: 'Roamer', kind: 'unique', locations: ['a', 'b'],
      routines: oneRoutine([{ id: 's-a', place: 'a', weight: 1, schedule: [] }, { id: 's-b', place: 'b', weight: 1, schedule: [] }], 'anywhere'),
    };
    const shut = { unlockedWhen: [{ all: [{ kind: 'trait' as const, id: 'never' }] }] };
    const opened = (locations: GameLocation[], draw: number) => {
      // The global source answers the other way, so a draw that reads it lands on the other end.
      vi.spyOn(Math, 'random').mockReturnValue(0.99 - draw);
      const host = newGameHost(withOpenings([action('first'), action('last')], { locations, entities: [roamer] }), { random: () => draw });
      host.newGame.start({});
      const { currentLocation, entityPositions, drawnOpening } = host.playStore.snapshot();
      return [currentLocation?.id, entityPositions.roamer, drawnOpening?.openingId];
    };

    it('draws the starting location, the cast and the Opening', () => {
      expect(opened([start('a'), start('b')], 0)).toEqual(['a', 'a', 'first']);
      expect(opened([start('a'), start('b')], 0.99)).toEqual(['b', 'b', 'last']);
    });

    it('draws the starting location with every one closed', () => {
      expect(opened([start('a', shut), start('b', shut)], 0)[0]).toBe('a');
      expect(opened([start('a', shut), start('b', shut)], 0.99)[0]).toBe('b');
    });
  });
});

describe('the settle under another drawn row', () => {
  const rows = { rain: { opening: action('w1', { weather: 'rain' }), ownerId: null }, plain: { opening: action('k2'), ownerId: null } };

  it('folds the same picks again under the row, with the ids the start minted, and leaves the log', () => {
    const { world, picks } = setupNamed('itemsWithEffectsAndBody');
    const host = newGameHost(withWeather({
      ...world, traits: [{ id: 'soaked', name: 'soaked', mode: 'alwaysOn', modifiers: [], requires: [{ all: [{ kind: 'weather', kinds: ['rain'] }] }] }],
    }));
    host.newGame.start(picks);
    const started = host.playStore.snapshot();
    expect(started.itemInstances.length).toBeGreaterThan(0);
    host.newGame.settleStart(rows.rain);
    const settled = host.playStore.snapshot();
    expect(settled.globalTraits.map((t) => t.id)).toEqual(['soaked']);
    expect(settled.itemInstances.map((i) => i.id)).toEqual(started.itemInstances.map((i) => i.id));
    expect(settled.logEntries).toBe(started.logEntries);
    host.newGame.settleStart(rows.plain);
    expect(host.playStore.get('globalTraits')).toEqual([]);
  });

  it('writes nothing for a loaded save', () => {
    const host = newGameHost(harborWorld());
    const before = host.playStore.getSnapshot();
    host.newGame.settleStart(rows.rain);
    expect(host.playStore.getSnapshot()).toBe(before);
  });
});
