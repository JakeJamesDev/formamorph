import { afterEach, describe, expect, it, vi } from 'vitest';
import { OPENING_SCENE_CUE } from '@/components/game/GamePrompts';
import type { NewGamePicks } from '@/lib/newGamePicks';
import type { PersonaPick } from '@/lib/persona';
import { DEFAULT_OPENING } from '@/lib/openings';
import { OPENING_SLICES } from '@/lib/openingState';
import { emptyPlaythrough, type PlaythroughState } from '@/lib/playthroughState';
import { PLAYER_START } from '@/lib/playerStart';
import { OPENING_STAND_IN } from '@/lib/turnPipeline/turnPasses';
import { oldtownStart as veiledStart } from '@/test/enabledGateWorld';
import { harborWorld } from '@/test/harborWorld';
import { oldtownStart as lockedStart } from '@/test/lockedGateWorld';
import { placements, worldWith as itemWorld } from '@/test/itemSeedWorld';
import { easy, hard, worldWith as optionWorld } from '@/test/optionStatWorld';
import { DARK, LIGHTS, world as lanternWorld } from '@/test/routineGatesWorld';
import { newGameHost } from '@/test/newGameStart/harness';
import { CAPTURING, compareSides, renumberIds, storedRecording, writeRecording } from '@/test/newGameStart/recording';
import { NEW_GAME_SETUPS } from '@/test/newGameStart/setups';
import { oneRoutine } from '@/test/routines';
import { FULL_PLAYTHROUGH, playedStates } from '@/test/saveFixtures/playthroughs';
import type { Daypart, Entity, EntityStart, GameLocation, GameState, ItemInstance, Opening, World } from '@/types';
import type { RunControl } from './runControl';

afterEach(() => { vi.restoreAllMocks(); });

/** Makes each minted id, the Playthrough Seed first, the same on every run, so the seeded places are too. */
const fixedIds = () => {
  let next = 0;
  vi.spyOn(crypto, 'randomUUID').mockImplementation(() => `00000000-0000-4000-8000-${String(++next).padStart(12, '0')}`);
};

const setupNamed = (name: string) => NEW_GAME_SETUPS.find((setup) => setup.name === name)!;

const action = (id: string, over: Partial<Opening> = {}): Opening => ({ id, text: `Opening ${id}.`, kind: 'action', ...over });
const start = (id: string, over: Partial<GameLocation> = {}): GameLocation => ({ id, name: id, isStarting: true, ...over });
const withOpenings = (openings: Opening[], over: Partial<World> = {}): World =>
  ({ ...harborWorld(), ...over, worldOverview: { ...harborWorld().worldOverview, openings } });
/** `world` with a weather that can change. */
const withWeather = (world: World): World =>
  ({ ...world, worldOverview: { ...world.worldOverview, weather: { allowed: ['clear', 'rain'] } } });

/** The run-control handles a start writes. */
const handlesOf = ({ entityOffer, openingSession }: RunControl) => [entityOffer, openingSession].map((handle) => handle.current);

describe('the state a new game leaves, with no view mounted', () => {
  const cases = NEW_GAME_SETUPS.flatMap((setup) => setup.randoms.map((random) => ({ name: setup.name, random, setup })));

  it.each(cases)('$name at random $random', async ({ setup, random }) => {
    vi.spyOn(Math, 'random').mockReturnValue(random);
    fixedIds();
    const host = newGameHost(setup.world, { random: () => random, followerBook: true });
    host.newGame.start(setup.picks);
    if (CAPTURING) await writeRecording(setup.name, random, host.recording());
    else {
      const { actual, expected } = compareSides(host.recording(), storedRecording(setup.name, random));
      expect(actual).toEqual(expected);
    }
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
      // Only a non-empty value matters here, so the rows are partial.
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
        // A night row settles its own fold, apart from the first one.
        world: withOpenings([action('a', { time: 'night' }), action('b')]),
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
      expect(handlesOf(host.run).map((handle, i) => handle === handles[i])).toEqual([true, true]);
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
    // A partial offer: the start only clears it.
    host.run.entityOffer.current = { comeAlong: [{ id: 'wren' }] } as unknown as RunControl['entityOffer']['current'];
    host.run.openingSession.current = { drawn: null, shown: ['old'], cue: { opening: action('old'), ownerId: null }, startLocationId: 'pier' };
    host.newGame.start(picks);
    const [offer, session] = handlesOf(host.run);
    expect(offer).toEqual({ comeAlong: [] });
    expect(session).toEqual({
      drawn: { opening: world.locations[0].openings![0], ownerId: null }, shown: [expect.stringContaining('h1')], cue: null, startLocationId: 'harbor',
    });
  });

  it('records the setup it opened with: the picks, the ids it minted and the log lines it wrote', () => {
    const { world, picks } = setupNamed('itemsWithEffectsAndBody');
    const host = newGameHost(world);
    host.newGame.start({ ...picks, options: { hard: true } });
    const { openingRecord: { setup, before }, itemInstances, logEntries } = host.playStore.snapshot();
    expect(before).toBeUndefined();
    expect(setup).toMatchObject({ traits: picks.traits ?? [], ownedTraits: picks.ownedTraits ?? {}, options: { hard: true } });
    expect(itemInstances.length).toBeGreaterThan(0);
    expect(setup?.mintedIds).toEqual(expect.arrayContaining(itemInstances.map((instance) => instance.id)));
    expect(logEntries.length).toBeGreaterThan(0);
    expect(setup?.startLogLines).toBe(logEntries.length);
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
      // The cast is placed from the Playthrough Seed, so the same ids give the same places.
      fixedIds();
      const host = newGameHost(withOpenings([action('first'), action('last')], { locations, entities: [roamer] }), { random: () => draw });
      host.newGame.start({});
      const { currentLocation, entityPositions, drawnOpening } = host.playStore.snapshot();
      return [currentLocation?.id, entityPositions.roamer, drawnOpening?.openingId];
    };

    it('draws the starting location and the Opening, and places the cast by the seed alone', () => {
      const [at, cast, row] = opened([start('a'), start('b')], 0);
      expect([at, row]).toEqual(['a', 'first']);
      expect(opened([start('a'), start('b')], 0.99)).toEqual(['b', cast, 'last']);
    });

    it('draws the starting location with every one closed', () => {
      expect(opened([start('a', shut), start('b', shut)], 0)[0]).toBe('a');
      expect(opened([start('a', shut), start('b', shut)], 0.99)[0]).toBe('b');
    });
  });
});

describe('what the setup leaves in play', () => {
  const started = (world: World, picks: NewGamePicks = {}) => {
    const host = newGameHost(world);
    host.newGame.start(picks);
    return host.playStore.snapshot();
  };

  const summary = (instances: readonly ItemInstance[]) => instances.map(({ item, where, quantity, visibility }) => ({ item, where, quantity, visibility }));

  it("seeds the Item Instances, the played entity's on the player", () => {
    const { itemInstances } = started(itemWorld({ placements }), { persona: { ref: { source: 'world', entityId: 'ferryman' } } });
    expect(summary(itemInstances)).toEqual([
      { item: { kind: 'item', itemId: 'lantern' }, where: { kind: 'you' }, quantity: 3, visibility: 'visible' },
      { item: { kind: 'item', itemId: 'oar' }, where: { kind: 'location', id: 'harbor' }, quantity: 1, visibility: 'hidden' },
    ]);
  });

  // Page one already shows the Routine the picks apply (Q12).
  it('opens on the Routine a setup pick applies', () => {
    const play = started(lanternWorld([LIGHTS, DARK]), { traits: ['lit'] });
    expect(play.entityPositions.pell).toBe('harbor');
    expect(play.uniqueStates.pell).toMatchObject({ routineId: 'lights', startId: 'lights-start', rolls: { dark: 'dark-start' } });
    expect(play.openingPlacement?.positions.pell).toBe('harbor');
  });

  it('opens on the fallback Routine without the pick', () => {
    const play = started(lanternWorld([LIGHTS, DARK]));
    expect(play.entityPositions.pell).toBe('lane');
    expect(play.uniqueStates.pell).toMatchObject({ routineId: 'dark', startId: 'dark-start' });
  });

  it('opens with the default Option value’s stat rows applied', () => {
    const { globalStats } = started(optionWorld([easy, hard]));
    expect(globalStats.find((s) => s.id === 'gold')).toMatchObject({ value: 60, max: 200, regen: 3 });
  });

  // A start never opens in an off or locked starting location (Q12, Q51, Q55).
  it('never starts in a starting location whose gate fails', () => {
    expect(started(veiledStart(0)).currentLocation?.id).toBe('harbor');
  });

  it('starts there while its gate holds', () => {
    expect(started(veiledStart(1)).currentLocation?.id).toBe('oldtown');
  });

  it('never starts in a locked starting location', () => {
    expect(started(lockedStart(false)).currentLocation?.id).toBe('harbor');
  });

  it('starts there once it is unlocked', () => {
    expect(started(lockedStart(true)).currentLocation?.id).toBe('oldtown');
  });

  it('starts with a seed of its own and no cooldown', () => {
    const newGame = () => {
      const { playthroughSeed, skillCooldowns } = started(harborWorld());
      return { playthroughSeed, skillCooldowns };
    };
    const first = newGame();
    const second = newGame();
    expect(first).toEqual({ playthroughSeed: expect.stringMatching(/\S/), skillCooldowns: {} });
    expect(second.playthroughSeed).toMatch(/\S/);
    expect(second.playthroughSeed).not.toBe(first.playthroughSeed);
  });
});

/** A game started on `picks` and rendered, so the play context holds what the session drew. */
const startedGame = (world: World, picks: NewGamePicks = {}, options: Parameters<typeof newGameHost>[1] = {}) => {
  const host = newGameHost(world, options);
  host.newGame.start(picks);
  host.rendered();
  return host;
};
type Host = ReturnType<typeof newGameHost>;

/** `host`'s game as a save of its page one holds it, loaded: the run handles are new. Its page one took place at `locationId`. */
const loadedFrom = (
  host: Host, over: Partial<PlaythroughState> = {}, locationId = host.playStore.get('currentLocation')?.id, random: () => number = () => 0.5,
) => newGameHost(host.world, {
  random, rolls: host.sessionRolls(), library: host.library(),
  held: {
    ...host.playStore.snapshot(), isGameStarted: true, openingAction: 'I look around.',
    fullMessageHistory: [
      { role: 'user', content: OPENING_STAND_IN },
      { role: 'assistant', content: JSON.stringify({ narration: 'The harbor wakes.', choices: [], stat_changes: [], turnId: 't0', locationId }) },
    ],
    ...over,
  },
});

const drawnIn = (host: Host) => host.playStore.get('drawnOpening')?.openingId ?? null;
/** Who `host` plays, as a regenerate hands the pick over. */
const playedAs = (host: Host): PersonaPick => {
  const libraryEntity = host.library().persona;
  return { ref: host.playStore.get('personaRef') ?? { source: 'none' }, ...(libraryEntity && { libraryEntity }) };
};
/** Redraws page one and applies it; answers the action box text. */
const redrawn = (host: Host, sent: string = OPENING_STAND_IN) => host.newGame.redraw(playedAs(host)).start(sent);
/** The slices whose value differs from `before`. */
const changedSince = (host: Host, before: Readonly<PlaythroughState>) => {
  const now = host.playStore.snapshot();
  return (Object.keys(now) as (keyof PlaythroughState)[]).filter((key) => JSON.stringify(now[key]) !== JSON.stringify(before[key]));
};

describe('the page-one redraw', () => {
  /** A game with items, a Body and an effect, whose rainy Opening turns a trait on. The first draw is the plain row. */
  const rainyGame = () => {
    const { world, picks } = setupNamed('itemsWithEffectsAndBody');
    const rainy = withWeather({
      ...world, traits: [{ id: 'soaked', name: 'soaked', mode: 'alwaysOn', modifiers: [], requires: [{ all: [{ kind: 'weather', kinds: ['rain'] }] }] }],
      worldOverview: { ...world.worldOverview, openings: [action('plain'), action('rainy', { weather: 'rain', time: 'night' })] },
    });
    return startedGame(rainy, picks, { random: () => 0 });
  };

  it('writes nothing until its start runs', () => {
    const host = rainyGame();
    const before = [host.playStore.getSnapshot(), host.viewStore.getSnapshot(), host.run.openingSession.current];
    const effects = [...host.effects];
    expect(host.newGame.redraw(playedAs(host))).toMatchObject({ narration: false, text: 'Opening rainy.' });
    expect([host.playStore.getSnapshot(), host.viewStore.getSnapshot(), host.run.openingSession.current].map((held, i) => held === before[i])).toEqual([true, true, true]);
    expect(host.effects).toEqual(effects);
  });

  it('settles the picks again under the row, with the ids the start minted', () => {
    const host = rainyGame();
    const started = host.playStore.snapshot();
    expect(started.itemInstances.length).toBeGreaterThan(0);
    redrawn(host);
    expect(host.playStore.get('globalTraits').map((t) => t.id)).toEqual(['soaked']);
    // Each settled slice holds what play left, so none passes by being as the start left it.
    const left: PlaythroughState = {
      ...emptyPlaythrough(), globalTraits: [{ id: 'gone', name: 'gone', modifiers: [] }], disabledTraitIds: ['gone'],
      appliedTraitValues: { gone: { mood: 1 } }, cascadeOffTraitIds: { global: ['gone'] }, ownedTraits: { gone: { chosen: ['gone'] } },
    };
    const settle = <K extends keyof PlaythroughState>(key: K) => host.playStore.set(key, left[key]);
    for (const key of OPENING_SLICES) {
      settle(key);
      expect(host.playStore.get(key), key).not.toEqual(started[key]);
    }
    // The first row again, so the settle gives what the start gave.
    redrawn(host);
    expect(drawnIn(host)).toBe('plain');
    for (const key of OPENING_SLICES) expect(host.playStore.get(key), key).toEqual(started[key]);
  });

  it('writes only what the settle gives, the hour, the weather and the Drawn Opening', () => {
    const host = rainyGame();
    // What the play left since the start: a settled slice goes back to its start, and every other one stays.
    host.playStore.set('globalTraits', [{ id: 'left-over', name: 'left-over', modifiers: [] }]);
    host.playStore.set('gameTime', 30);
    host.playStore.set('playerNotes', 'Ask about the bell.');
    const before = host.playStore.snapshot();
    const draft = host.playStore.draft();
    redrawn(host);
    expect(changedSince(host, before).sort()).toEqual(
      ['appliedTraitValues', 'drawnOpening', 'globalTraits', 'logEntries', 'openingRecord', 'startHour', 'weather'],
    );
    expect(host.playStore.get('weather')).toBe('rain');
    expect(host.playStore.get('startHour')).not.toBeNull();
    // A replace drops an open draft.
    expect(draft.isOpen()).toBe(true);
    draft.drop();
  });

  it('marks whether the row authored the weather, and clears the Weather Change', () => {
    const host = rainyGame();
    const since = host.effects.length;
    redrawn(host);
    redrawn(host);
    expect(host.effects.slice(since)).toEqual(['startWeatherSet true', 'clearWeatherChange', 'startWeatherSet false', 'clearWeatherChange']);
    expect(host.playStore.snapshot()).toMatchObject({ startHour: null, weather: 'clear' });
  });

  it('settles a loaded save as it settles the live game', () => {
    const live = rainyGame();
    const loaded = loadedFrom(live);
    redrawn(live);
    redrawn(loaded);
    expect(loaded.playStore.get('globalTraits').map((t) => t.id)).toEqual(['soaked']);
    for (const key of OPENING_SLICES) expect(loaded.playStore.get(key), key).toEqual(live.playStore.get(key));
  });

  it('changes no trait, item or Body when the library no longer has the persona', () => {
    const host = rainyGame();
    const before = host.playStore.snapshot();
    host.newGame.redraw(null).start(OPENING_STAND_IN);
    expect(changedSince(host, before).sort()).toEqual(['drawnOpening', 'startHour', 'weather']);
  });

  it('works on a save that recorded no setup, and changes no trait, item or Body', () => {
    const host = loadedFrom(rainyGame(), { openingRecord: {} });
    const before = host.playStore.snapshot();
    expect(before.itemInstances.length).toBeGreaterThan(0);
    redrawn(host);
    expect(drawnIn(host)).toBe('rainy');
    expect(changedSince(host, before).sort()).toEqual(['drawnOpening', 'startHour', 'weather']);
  });

  it('draws every row before it draws one again', () => {
    const host = startedGame(withOpenings([action('a'), action('b'), action('c')]), {}, { random: () => 0 });
    const seen = [drawnIn(host)];
    for (let i = 0; i < 2; i++) { redrawn(host); seen.push(drawnIn(host)); }
    expect(seen).toEqual(['a', 'b', 'c']);
    redrawn(host);
    expect(drawnIn(host)).not.toBe('c');
  });

  it('opens on the default Opening when the pool is empty, and leaves the shown list as it was', () => {
    const host = startedGame(harborWorld());
    host.run.openingSession.current = { ...host.run.openingSession.current, drawn: null, shown: ['gone'] };
    const redraw = host.newGame.redraw(playedAs(host));
    expect(redraw).toMatchObject({ narration: false, text: OPENING_SCENE_CUE });
    // A key an earlier draw left, which the default Opening has none of.
    host.playStore.set('drawnOpening', { ownerId: null, openingId: 'gone' });
    expect(redraw.start(OPENING_STAND_IN)).toBe(OPENING_SCENE_CUE);
    expect(host.run.openingSession.current).toMatchObject({ drawn: { opening: DEFAULT_OPENING, ownerId: null }, shown: ['gone'] });
    expect(host.playStore.get('drawnOpening')).toBeNull();
  });

  it('answers an Opening Narration with its text resolved, its owner as the Entity Name', () => {
    const { world } = setupNamed('openingNarration');
    const bram = { id: 'bram', name: 'Bram', locations: ['harbor'], openings: [{ ...action('b1'), kind: 'narration', text: '{{char}} feeds a {{ph:gull:world:b1}} gull.' }] } as Entity;
    const host = startedGame({ ...withOpenings([action('a')], { entities: [bram] }), placeholders: world.placeholders }, {}, { random: () => 0, rolls: { world: { gull: 'speckled' }, unique: {} } });
    expect(host.newGame.redraw(playedAs(host))).toMatchObject({ narration: true, text: 'Bram feeds a speckled gull.' });
  });

  describe('the action box text', () => {
    it("gives back the player's own edit when the same row is drawn, and the new row's text when it is not", () => {
      const only = startedGame(withOpenings([action('a')]));
      only.run.openingAction.current = 'I knock twice.';
      expect(redrawn(only)).toBe('I knock twice.');

      const two = startedGame(withOpenings([action('a'), action('b')]), {}, { random: () => 0 });
      two.run.openingAction.current = 'I knock twice.';
      expect(redrawn(two)).toBe('Opening b.');
    });

    it('keeps the real text of a save from before the stand-in, on its first redraw only', () => {
      const host = loadedFrom(startedGame(withOpenings([action('a'), action('b')]), {}, { random: () => 0 }));
      expect(redrawn(host, 'I step ashore.')).toBe('I step ashore.');
      expect(drawnIn(host)).toBe('b');
      expect(redrawn(host, 'I step ashore.')).toBe('Opening a.');
    });

    it("takes the drawn row's text on a loaded save whose history holds the stand-in", () => {
      const host = loadedFrom(startedGame(withOpenings([action('a')])));
      expect(redrawn(host)).toBe('Opening a.');
    });
  });
});

describe('the places a start gives', () => {
  const night = { start: 18 * 60, end: 6 * 60 };
  const spot = (place: string, over: Partial<EntityStart> = {}): EntityStart => ({ id: `at-${place}`, place, weight: 1, schedule: [], ...over });
  const unique = (id: string, starts: EntityStart[], over: Partial<Entity> = {}): Entity =>
    ({ id, name: id, kind: 'unique', knownIn: ['harbor'], routines: oneRoutine(starts, 'anywhere'), ...over }) as Entity;
  /** Comes to the harbor at night. */
  const patron = unique('patron', [spot('loft', { schedule: [{ id: 'late', time: night, action: { kind: 'stay', place: 'harbor' } }] })]);
  /** Leaves the harbor at night. */
  const guard = unique('guard', [spot('harbor', { schedule: [{ id: 'off', time: night, action: { kind: 'away' } }] })]);
  const places = [start('harbor'), { id: 'loft', name: 'loft' }, { id: 'yard', name: 'yard' }];
  const links = ['loft', 'yard'].map((to) => ({ id: to, a: 'harbor', b: to, aToB: {}, bToA: {} }));
  const harborAt = (openings: Opening[], entities: Entity[], defaultTime?: Daypart, over: Partial<World> = {}): World => {
    const world = withOpenings(openings, { locations: places, connections: links, entities, ...over });
    return { ...world, worldOverview: { ...world.worldOverview, ...(defaultTime && { defaultTime }) } };
  };

  it.each([
    ['a Night world', 'night', undefined, ['patron/p1']],
    ['a Night Opening', undefined, 'night', ['patron/p1']],
    ['neither set', undefined, undefined, ['guard/g1']],
    ['a Morning Opening in a Night world', 'night', 'morning', ['guard/g1']],
  ] as const)('lets only whoever is at the harbor at that hour greet the player: %s', (_name, world, row, greeters) => {
    const time = row && { time: row };
    const entities = [{ ...patron, openings: [action('p1', time)] }, { ...guard, openings: [action('g1', time)] }];
    expect(drawable(harborAt([], entities, world))).toEqual(greeters);
  });

  /** A morning row and a night row, with a follower, and a diver whose cellar is open in the morning alone. */
  const tides = () => harborAt(
    [action('dawn', { time: 'morning' }), action('dusk', { time: 'night' })],
    [patron, guard, unique('hound', [spot(PLAYER_START, { beginsFollowing: true })]), unique('diver', [spot('cellar'), spot('yard', { weight: 0 })])],
    undefined,
    {
      locations: [...places, { id: 'cellar', name: 'cellar', enabledWhen: [{ all: [{ kind: 'time' as const, dayparts: ['morning' as const] }] }] }],
      connections: [...links, { id: 'cellar', a: 'harbor', b: 'cellar', aToB: {}, bToA: {} }],
    },
  );
  const positions = (host: Host) => host.playStore.get('entityPositions');

  it("places everyone again for the new row's hour, and keeps the player's Hides", () => {
    const host = startedGame(tides(), {}, { random: () => 0 });
    expect(positions(host)).toEqual({ patron: 'loft', guard: 'harbor', hound: 'harbor', diver: 'cellar' });
    host.playStore.set('entityHides', { patron: 'harbor' });

    redrawn(host);

    expect(positions(host)).toEqual({ patron: 'harbor', hound: 'harbor', diver: 'yard' });
    expect(host.playStore.get('uniqueStates').hound.follow).toEqual({ mode: 'following' });
    expect(host.playStore.get('entityHides')).toEqual({ patron: 'harbor' });
    expect(host.playStore.get('openingPlacement')?.positions).toEqual(positions(host));

    redrawn(host);

    expect(positions(host)).toEqual({ patron: 'loft', guard: 'harbor', hound: 'harbor', diver: 'cellar' });
  });

  it('writes the places with the player where they are now, and judges the rows at the starting location', () => {
    const host = startedGame(tides(), {}, { random: () => 0 });
    host.playStore.set('currentLocation', { id: 'loft', name: 'loft' });

    redrawn(host);

    expect(drawnIn(host)).toBe('dusk');
    expect(positions(host)).toEqual({ patron: 'harbor', hound: 'loft', diver: 'yard' });
  });

  it('moves nobody on a save that recorded no setup', () => {
    const save = loadedFrom(startedGame(tides(), {}, { random: () => 0 }), { openingRecord: {} });
    const before = save.playStore.snapshot();

    redrawn(save);

    expect(drawnIn(save)).not.toBeNull();
    expect(changedSince(save, before).filter((key) => ['entityPositions', 'uniqueStates', 'genericStates', 'openingPlacement'].includes(key)))
      .toEqual([]);
  });
});

/** Random values spread over [0, 1), so draws over them reach every row of a small pool. */
const GRID = Array.from({ length: 20 }, (_, i) => (i + 0.5) / 20);
/** The drawn row as `owner/opening`; `world/default` for the default Opening. */
const keyIn = (host: Host) => {
  const { ownerId = null, openingId = 'default', locationId = null } = host.playStore.get('drawnOpening') ?? {};
  return `${locationId ?? ownerId ?? 'world'}/${openingId}`;
};
const rowsOf = (keys: string[]) => [...new Set(keys)];
/** The rows a new game on `picks` can draw, in pool order. */
const drawable = (world: World, picks: NewGamePicks = {}) =>
  rowsOf(GRID.map((draw) => keyIn(startedGame(world, picks, { random: () => draw }))));

describe('the Opening pool', () => {
  /** Forgets what the session showed, so the next draw is over the whole pool, and the recorded row, so a redraw writes its own. */
  const unshown = (host: Host) => {
    host.run.openingSession.current = { ...host.run.openingSession.current, shown: [], drawn: null };
    host.playStore.set('drawnOpening', { ownerId: null, openingId: 'unwritten' });
  };
  /** Every setup's row by draw: a start's, a redraw's over the same game, and a redraw's over its loaded save. The same
   *  rows in the same shares are one pool. */
  const poolsOf = (world: World, picks: NewGamePicks = {}, over: Partial<PlaythroughState> = {}) => {
    const pools = { start: [] as string[], redraw: [] as string[], loaded: [] as string[] };
    for (const draw of GRID) {
      const random = () => draw;
      const live = startedGame(world, picks, { random });
      const save = loadedFrom(live, over, undefined, random);
      pools.start.push(keyIn(live));
      unshown(save);
      unshown(live);
      redrawn(live);
      pools.redraw.push(keyIn(live));
      redrawn(save);
      pools.loaded.push(keyIn(save));
    }
    return pools;
  };

  // Each of these has an owner that the setup turns on or off.
  const GATED: Record<string, string[]> = {
    openingOwnerEnabledRows: ['ringer/r1', 'warden/h1', 'bram/b1'],
    chosenLocationOwnOpening: ['loft/l1'],
    personaSelfOpening: ['actor/s1'],
  };

  it.each(NEW_GAME_SETUPS)('is one pool for a start, a redraw and a loaded save: $name', ({ world, picks }) => {
    const { start, redraw, loaded } = poolsOf(world, picks);
    expect(redraw).toEqual(start);
    expect(loaded).toEqual(start);
  });

  it('is one pool with weights and every kind of owner', () => {
    const at = (id: string, over: Partial<Entity>): Entity =>
      ({ id, name: id, locations: ['harbor'], knownIn: ['harbor'], ...over }) as Entity;
    const world = withOpenings([action('w1'), action('w2')], {
      locations: [start('harbor', { openings: [action('h1')] }), { id: 'loft', name: 'loft', openings: [action('l1')] }],
      entities: [at('bram', { openings: [action('b1')], openingWeights: { b1: 3 } }), at('away', { locations: ['loft'], openings: [action('x1')] })],
    });
    const { start: started, redraw, loaded } = poolsOf(world);
    expect(rowsOf(started)).toEqual(['world/w1', 'world/w2', 'harbor/h1', 'bram/b1']);
    expect(started.filter((key) => key === 'bram/b1')).toHaveLength(10);
    expect(redraw).toEqual(started);
    expect(loaded).toEqual(started);
  });

  it.each(Object.entries(GATED))('holds the owners the setup leaves on: %s', (name, rows) => {
    const { world, picks } = setupNamed(name);
    expect(rowsOf(poolsOf(world, picks).start)).toEqual(rows);
  });

  it('reads the places page one was drawn in, on a save the player moved on from', () => {
    const { world, picks } = setupNamed('startingLocationOwnOpening');
    const moved = { currentLocation: { id: 'loft', name: 'Loft' } };
    expect(rowsOf(poolsOf({ ...world, locations: [...world.locations, { id: 'loft', name: 'Loft' }] }, picks, moved).loaded)).toEqual(['harbor/h1']);
  });

  it("holds the Custom Persona entity's Self Opening under a library persona with none", () => {
    const self = { id: 'self', name: 'Self', customPersona: true, openings: [action('c1', { self: true })] } as Entity;
    const mira: Entity = { id: 'mira', name: 'Mira', persona: true };
    const { redraw, loaded } = poolsOf(
      withOpenings([action('w1')], { entities: [self] }), { persona: { ref: { source: 'library', entityId: 'mira' }, libraryEntity: mira } },
    );
    expect(rowsOf(redraw)).toEqual(['self/c1']);
    expect(loaded).toEqual(redraw);
  });

  describe('on a save that stored no opening placement', () => {
    type Gate = NonNullable<NonNullable<Entity['routines']>[number]['requires']>[number]['all'][number];
    const bell = { id: 'bell', name: 'bell', modifiers: [] };
    const porter: Entity = { id: 'porter', name: 'Porter', persona: true, traits: [bell] };
    const guest: Entity = { id: 'odette', name: 'Odette', traits: [bell] };
    const hard = { id: 'hard', name: 'Hard', type: 'boolean' as const, default: false, shownToPlayer: true, midGame: false };
    const gates: { by: string; gate: Gate; picks: NewGamePicks }[] = [
      { by: 'a picked trait', gate: { kind: 'trait', id: 'bell' }, picks: { traits: ['bell'] } },
      { by: "a world character's picked trait", gate: { kind: 'trait', id: 'bell', owner: { kind: 'entity', id: 'porter' } }, picks: { ownedTraits: { porter: ['bell'] } } },
      { by: "a library character's picked trait", gate: { kind: 'trait', id: 'bell', owner: { kind: 'entity', id: 'odette' } }, picks: { characters: [guest], ownedTraits: { odette: ['bell'] } } },
      { by: 'a World Option', gate: { kind: 'option', id: 'hard' }, picks: { options: { hard: true } } },
      { by: 'the persona', gate: { kind: 'playingAs', id: 'porter' }, picks: { persona: { ref: { source: 'world', entityId: 'porter' } } } },
    ];

    it.each(gates)('places the cast by $by', ({ gate, picks }) => {
      const at = (id: string, place: string, over: object = {}) => ({ ...oneRoutine([{ id: `${id}-start`, place, weight: 1, schedule: [] }])[0], id, ...over });
      const ringer: Entity = {
        id: 'ringer', name: 'Ringer', kind: 'unique', knownIn: ['harbor'], openings: [action('r1')],
        routines: [at('away', 'loft', { requires: [{ all: [{ ...gate, not: true }] }] }), at('home', 'harbor')],
      };
      const world = { ...harborWorld(), locations: [start('harbor'), { id: 'loft', name: 'Loft' }], entities: [ringer, porter], traits: [bell], options: [hard] };
      const loaded = (from: NewGamePicks) => rowsOf(poolsOf(world, from, { openingPlacement: undefined, openingRecord: {} }).loaded);
      expect(loaded(picks)).toEqual(['ringer/r1']);
      expect(loaded({ ...picks, traits: [], ownedTraits: {}, options: {}, persona: undefined })).toEqual(['world/default']);
    });
  });
});

describe('the pool of a game in progress', () => {
  const dusk = [{ all: [{ kind: 'time' as const, dayparts: ['night' as const] }] }];
  const dawn = [{ all: [{ kind: 'time' as const, dayparts: ['morning' as const] }] }];
  const keyed = [{ all: [{ kind: 'opening' as const, openings: [{ ownerId: 'echo', openingId: 'e1' }] }] }];
  const owner = (id: string, over: Partial<Entity>): Entity => ({ id, name: id, locations: ['harbor'], knownIn: ['harbor'], ...over }) as Entity;
  const world = () => withOpenings([action('w1')], { entities: [
    owner('watch', { enabledWhen: dusk, openings: [action('n1', { time: 'night' })] }),
    owner('rower', { enabledWhen: dawn, openings: [action('o1', { time: 'night' })] }),
    owner('echo', { enabledWhen: keyed, openings: [action('e1')] }),
  ] });

  it("judges each row of a save without a setup under the row's own Time and Drawn Opening", () => {
    const rows: string[] = [];
    for (const draw of GRID) {
      const save = loadedFrom(startedGame(world(), {}, { random: () => draw }), { openingRecord: {} }, undefined, () => draw);
      save.run.openingSession.current = { ...save.run.openingSession.current, shown: [], drawn: null };
      redrawn(save);
      rows.push(keyIn(save));
    }
    expect(rowsOf(rows)).toEqual(['world/w1', 'watch/n1', 'echo/e1']);
  });

  it('draws the cue after an Opening Narration from the setup, not from what page one left', () => {
    const bell = { id: 'bell', name: 'bell', modifiers: [] };
    const gated = withOpenings([action('n', { kind: 'narration' }), action('a')], {
      traits: [bell],
      entities: [owner('ringer', { enabledWhen: [{ all: [{ kind: 'trait', id: 'bell' }] }], openings: [action('r1')] })],
    });
    const save = loadedFrom(startedGame(gated, { traits: ['bell'] }, { random: () => 0 }), { disabledTraitIds: ['bell'] }, undefined, () => 0.99);
    expect(save.newGame.cue()).toBe('Opening r1.');
  });
});

describe('the first draw follows the setup', () => {
  const bell = { id: 'bell', name: 'bell', modifiers: [] };
  const rows = (on: boolean) => [{ all: [{ kind: 'trait' as const, id: 'bell', ...(!on && { not: true as const }) }] }];
  const rung: NewGamePicks = { traits: ['bell'] };
  const inHarbor = (id: string, over: Partial<Entity> = {}): Entity => ({ id, name: id, locations: ['harbor'], knownIn: ['harbor'], ...over }) as Entity;
  const atTime = (...dayparts: ('morning' | 'night')[]) => [{ all: [{ kind: 'time' as const, dayparts }] }];

  const owners: [string, (on: boolean) => { world: World; picks: NewGamePicks }, string[], string[]][] = [
    ['an entity', (on) => ({ world: withOpenings([action('w1')], { traits: [bell], entities: [inHarbor('ringer', { enabledWhen: rows(on), openings: [action('r1')] })] }), picks: rung }),
      ['world/w1', 'ringer/r1'], ['world/w1']],
    ['the starting location', (on) => ({ world: withOpenings([action('w1')], { traits: [bell], locations: [start('harbor', { enabledWhen: rows(on), openings: [action('h1')] })] }), picks: rung }),
      ['world/w1', 'harbor/h1'], ['world/w1']],
    ['the played persona', (on) => ({
      world: withOpenings([action('w1')], { traits: [bell], entities: [inHarbor('actor', { persona: true, enabledWhen: rows(on), openings: [action('s1', { self: true })] })] }),
      picks: { ...rung, persona: { ref: { source: 'world', entityId: 'actor' } } },
    }), ['actor/s1'], ['actor/s1']],
    ['an added library character', (on) => ({
      world: withOpenings([action('w1')], { traits: [bell] }),
      picks: { ...rung, characters: [inHarbor('odette', { locations: [], enabledWhen: rows(on), openings: [action('o1')] })] },
    }), ['odette/o1'], ['world/w1']],
  ];

  it.each(owners)('draws by whether the setup leaves %s on', (_name, setup, on, off) => {
    const drawnWith = (holds: boolean) => { const { world, picks } = setup(holds); return drawable(world, picks); };
    expect(drawnWith(true)).toEqual(on);
    expect(drawnWith(false)).toEqual(off);
  });

  it("judges each owner under the row's own Time", () => {
    const world = withOpenings([action('w1')], {
      entities: [
        inHarbor('owl', { enabledWhen: atTime('night'), openings: [action('n1', { time: 'night' })] }),
        inHarbor('lark', { enabledWhen: atTime('morning'), openings: [action('n2', { time: 'night' })] }),
      ],
    });
    expect(drawable(world)).toEqual(['world/w1', 'owl/n1']);
  });

  it('judges each owner under its own Drawn Opening', () => {
    const gatedOn = (id: string) => inHarbor(id, {
      enabledWhen: [{ all: [{ kind: 'opening' as const, openings: [{ ownerId: id, openingId: `${id}-row` }] }] }],
      openings: [action(`${id}-row`)],
    });
    expect(drawable(withOpenings([], { entities: [gatedOn('ann'), gatedOn('ben')] }))).toEqual(['ann/ann-row', 'ben/ben-row']);
  });

  it('opens on the default, with no Drawn Opening, when every row fails', () => {
    const world = withOpenings([], { traits: [bell], entities: [inHarbor('ringer', { enabledWhen: rows(true), openings: [action('r1')] })] });
    const host = startedGame(world);
    expect([host.playStore.get('drawnOpening'), host.viewStore.get('playerInput')]).toEqual([null, OPENING_SCENE_CUE]);
  });

  it('never picks a night-only starting location in a morning world, whatever its Opening asks', () => {
    const world = withOpenings([action('w1')], {
      locations: [start('harbor'), start('crypt', { enabledWhen: atTime('night'), openings: [action('c1', { time: 'night' })] })],
    });
    const games = GRID.map((draw) => startedGame(world, {}, { random: () => draw }));
    expect(rowsOf(games.map((host) => host.playStore.get('currentLocation')!.id))).toEqual(['harbor']);
  });

  it('still starts in the only starting location when it is off', () => {
    const world = withOpenings([action('w1')], { locations: [start('harbor', { enabledWhen: atTime('night'), openings: [action('h1')] })] });
    expect(startedGame(world).playStore.get('currentLocation')?.id).toBe('harbor');
    expect(drawable(world)).toEqual(['world/w1']);
  });

  it.each([
    ['openingTurnsTraitOn', 'The gold flag flies.', ['Applied trait: soaked', 'Starting in location: Harbor']],
    ['openingTurnsPickedTraitOff', 'The plain flag flies.', ['Starting in location: Harbor']],
  ])("logs the traits the row leaves on, and its text reads their pins: %s", (name, text, log) => {
    const { world, picks } = setupNamed(name);
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const host = startedGame(world, picks, { random: () => 0 });
    expect(host.viewStore.get('playerInput')).toBe(text);
    expect(host.playStore.get('logEntries').map((entry) => entry.text)).toEqual(log);
  });

  /** A world whose Opening reads a Wildcard that a trait of `id` pins. */
  const pinning = (id: string, over: Partial<Entity>, openings: Opening[]) => withOpenings(openings, {
    traits: [bell],
    placeholders: [{ id: 'sea', name: 'sea', values: [{ id: 'calm', text: 'calm' }] }],
    entities: [inHarbor(id, { traits: [{ id: 'gale', name: 'gale', modifiers: [], placeholderPins: [{ placeholderId: 'sea', value: 'stormy' }] }], ...over })],
  });
  const seaText = 'The sea is {{ph:sea:world:p1}}.';

  it.each([
    ['an entity the setup turns on', rows(true), 'The sea is stormy.'],
    ['none from an entity the setup turns off', rows(false), 'The sea is calm.'],
  ])('pins page one by the traits of %s', (_name, enabledWhen, text) => {
    const world = pinning('keeper', { enabledWhen }, [action('w1', { text: seaText })]);
    const host = startedGame(world, { traits: ['bell'], ownedTraits: { keeper: ['gale'] } });
    expect(host.viewStore.get('playerInput')).toBe(text);
  });

  it.each([
    ['names the item, once, for a trait it switches on', undefined, ['Trait switched on: wolfish (by Flask)']],
    ['says nothing of a trait it switches on that a gate then turns off', [{ all: [{ kind: 'trait' as const, id: 'tame', not: true as const }] }], []],
  ])('%s', (_name, requires, lines) => {
    const items = setupNamed('itemsWithEffectsAndBody');
    const [porter] = items.world.entities;
    const wolfish = { id: 'wolfish', name: 'wolfish', requires, modifiers: [{ id: 'w-mood', kind: 'stat' as const, statId: 'mood', facet: 'value' as const, amount: 1 }] };
    const host = startedGame({ ...items.world, // With no stat of its own, the persona's trait moves the global one, so it gets an "Applied trait" line.
    entities: [{ ...porter, stats: [], traits: [wolfish, { id: 'tame', name: 'tame', modifiers: [] }] }],
      items: items.world.items?.map((item) => (item.id !== 'flask' ? item : {
        ...item, modifiers: [...item.modifiers, { id: 'flask-tame', kind: 'trait' as const, traitId: 'tame', when: 'owned' as const }],
      })) }, items.picks);
    expect(host.playStore.get('logEntries').map((entry) => entry.text).filter((text) => text.includes('wolfish'))).toEqual(lines);
  });

  it('keeps one id per item when the drawn row settles a fold of its own', () => {
    const items = setupNamed('itemsWithEffectsAndBody');
    const world = { ...items.world, worldOverview: { ...items.world.worldOverview, openings: [action('n1', { time: 'night' })] } };
    const host = startedGame(world, items.picks);
    const ids = () => host.playStore.get('itemInstances').map((instance) => instance.id);
    const started = ids();
    redrawn(host);
    expect(ids()).toEqual(started);
  });
});

describe('the cue', () => {
  const narrated = (id: string) => action(id, { kind: 'narration' });

  it('is the drawn Opening Action', () => {
    expect(startedGame(withOpenings([action('a'), action('b')]), {}, { random: () => 0.99 }).newGame.cue()).toBe('Opening b.');
  });

  it('is one action row of the pool, kept for the session, after an Opening Narration', () => {
    // The global source answers the other way, so a cue that reads it lands on the other row.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const draws = [0, 0.99, 0, 0];
    const host = startedGame(withOpenings([narrated('n'), action('a'), action('b')]), { locationId: 'harbor' }, { random: () => draws.shift() ?? 0 });
    expect(drawnIn(host)).toBe('n');
    const { drawn, shown } = host.run.openingSession.current;
    expect([host.newGame.cue(), host.newGame.cue()]).toEqual(['Opening b.', 'Opening b.']);
    // It is no draw of page one: the row on screen and the shown list stay.
    expect(host.run.openingSession.current).toMatchObject({ drawn, shown });
    expect(drawnIn(host)).toBe('n');
  });

  it('is the default Opening when the pool has no action row', () => {
    expect(startedGame(withOpenings([narrated('n')])).newGame.cue()).toBe(OPENING_SCENE_CUE);
  });

  it('comes from the pool on a loaded save', () => {
    expect(loadedFrom(startedGame(withOpenings([narrated('n'), action('a')]), {}, { random: () => 0 })).newGame.cue()).toBe('Opening a.');
  });
});
