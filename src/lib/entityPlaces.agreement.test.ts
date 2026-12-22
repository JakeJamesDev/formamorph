import { describe, expect, it } from 'vitest';
import type {
  Connection,
  Entity,
  GameLocation,
  PersonaRef,
  ScheduleRow,
  Stat,
  WorldOverview,
} from '@/types';
import { PLAYER_START } from '@/lib/playerStart';
import {
  canStartAt, idsAt, idsAtAny, namedPlacesOf, positionAmong, positionsIn, presenceIn, samplePlacement, startPlacesOf, type PlacesOf, type PlacesWorld,
} from '@/lib/entityPlaces';
import { pickMarks, type PickMark } from '@/lib/entityPicking';
import { presenceLines } from '@/lib/locationPresenceReasons';
import { castCourses, withFirstTraversable } from '@/lib/entityKind';
import { placedIn, presentEntityIds, type Standings } from '@/lib/entityPresence';
import { EMPTY_BOOK, runtimeCourse, type PositionBook } from '@/lib/positionEngine';
import { placeAll, positionWorld, scriptPlaces } from '@/lib/positionPlay';
import { discoveredAsEntities, selectReachableVisitors } from '@/lib/runtimeCharacters';
import { startsMet } from '@/lib/presence';
import { locationForPersonaPick, offeredStartLocations } from '@/lib/personaPick';
import { mapRosterOf } from '@/test/mapRosterOf';
import { nearbyPlaces } from '@/lib/locationGraph';
import { reachableEntityIds, sublocationEntityIds } from '@/lib/locationContext';
import { inPlayOwners } from '@/lib/ownedTraitsInPlay';
import { snapshotOf } from '@/lib/sandboxSnapshot';
import type { SandboxState } from '@/lib/statCodeTurn';
import { inventoryOwnersIn, liveChipScene, sceneRosterValues, type LiveSceneSources } from '@/lib/chipValues/liveScene';
import { tourEntityPresence, type TourWorld } from '@/lib/authoringTour/steps';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import { NOON } from '@/test/entityKindFixture';
import { statBoxLookups } from '@/lib/codeWorldLookup';
import { sampleStart } from '@/lib/startingLocation';
import { buildAiContext } from '@/lib/testBench/aiContext';
import { buildLens, EMPTY_LENS, lensWithPersona } from '@/lib/testBench/lens';
import { buildOpening, primeOpeningRolls } from '@/lib/testBench/opening';
import { openingPool, openingsEditorView, startMinute, type PoolEntry } from '@/lib/openings';
import { standaloneStateOf } from '@/lib/openingState';
import { newGamePool } from '@/lib/newGameOpening';
import { selectVisitorAdditions } from '@/lib/turnPipeline/narrationReading';
import { openingPlacesOf, placementOf } from '@/lib/openingPlacement';

import { runRules, type RuleWorld } from '@/lib/testBench/rules';
import { buildWorldIndex } from '@/lib/formaquestion/worldIndex';
import { playerViewWorld } from '@/lib/formaquestion/playerViewWorld';
import type { PlayerView } from '@/lib/formaquestion/playerView';
import type { GameState } from '@/types';
import { oneRoutine } from '@/test/routines';
const CARD_SELF: Stat = { id: 's', name: 'S', type: 'number', description: '', min: 0, max: 10, regen: 0, descriptors: [] };

/**
 * Every reader of where an entity is, held to the Entity Places module on one world. A reader joins the table when it
 * moves to the module; each row names the question it asks.
 */

// The square holds the bakery and the chapel, and is flagged starting; the docks are linked to the square; the
// lighthouse is linked to nothing, so no row can reach it.
const loc = (id: string, over: Partial<GameLocation> = {}): GameLocation => ({ id, name: id, ...over });
const LOCATIONS: GameLocation[] = [
  loc('square', { isStarting: true }), loc('bakery', { parentId: 'square' }), loc('chapel', { parentId: 'square' }),
  loc('docks'), loc('lighthouse'),
];
const CONNECTIONS: Connection[] = [{ id: 'quay-road', a: 'square', b: 'docks', aToB: {}, bToA: {} }];
const WORLD: PlacesWorld = { locations: LOCATIONS, connections: CONNECTIONS };

const row = (id: string, time: ScheduleRow['time'], place: string): ScheduleRow => ({ id, time, action: { kind: 'stay', place } });
const MORNING = { start: 360, end: 720 };

// The cast as an unreleased world stores it: the baker and the gulls still carry a stale list (Q5).
const CAST: Entity[] = ([
  { id: 'baker', name: 'Baker', kind: 'unique', locations: ['bakery', 'square', 'docks', 'lighthouse'], routines: oneRoutine([
    { id: 'b1', place: 'bakery', weight: 2, schedule: [row('b1-am', MORNING, 'square')] },
    { id: 'b2', place: 'docks', weight: 1, schedule: [row('b2-day', 'allDay', 'lighthouse')] },
  ], ['chapel']) },
  { id: 'gulls', name: 'Gulls', kind: 'generic', locations: ['docks', 'square', 'chapel'], routines: oneRoutine([
    { id: 'g1', place: 'docks', weight: 1, schedule: [] },
    { id: 'g2', place: 'docks', weight: 1, schedule: [row('g2-day', 'allDay', 'square')] },
    { id: 'g3', place: 'chapel', weight: 1, schedule: [] },
  ]) },
  { id: 'friar', name: 'Friar', kind: 'unique', routines: oneRoutine([{ id: 'f1', place: 'chapel', weight: 1, schedule: [] }], 'anywhere') },
  { id: 'urchin', name: 'Urchin', kind: 'unique', routines: oneRoutine([{ id: 'u1', place: PLAYER_START, weight: 1, schedule: [] }], []) },
] satisfies Entity[]);

/** A character the story met at the docks this playthrough. */
const MET = [{ entity: { id: 'sailor', name: 'Sailor' }, locationId: 'docks', sourceTurnId: 't-2' }];
const RUNTIME = discoveredAsEntities(MET);
const EVERYONE = [...CAST, ...RUNTIME];

// The book a game reads at noon with the player in the square: every entity with a kind placed by the engine.
const BOOK = placeAll(EMPTY_BOOK, positionWorld(
  [...castCourses(CAST), runtimeCourse(MET[0])!], NOON, 'square', LOCATIONS, CONNECTIONS, () => 0, 'square',
));

// The same book with the baker and the gulls unplaced: each has a kind and no Position, and stands nowhere (Q10).
const { baker: _baker, ...placedButBaker } = BOOK.positions;
const { gulls: _gulls, ...genericsButGulls } = BOOK.generics;
const UNPLACED: PositionBook = { ...BOOK, positions: placedButBaker, generics: genericsButGulls };

// The player hides three of them, each where a body of it stands.
const HIDDEN: PositionBook = { ...BOOK, hides: { baker: BOOK.positions.baker, gulls: 'square', sailor: 'docks' } };

const BOOKS = [
  { name: 'everyone placed', book: BOOK },
  { name: 'the baker and the gulls with no Position', book: UNPLACED },
  { name: 'the baker, the gulls and the sailor hidden', book: HIDDEN },
];

const liveSources = (standings: Standings): LiveSceneSources => ({
  overview: '', stats: [], statPlacement: { groups: [], authored: [] }, traits: [], traitGroups: [],
  resolve: (text) => text, resolveTrait: (_t, text) => text, resolveEntity: (_e, text) => text,
  persona: null, location: null, locations: LOCATIONS, connections: CONNECTIONS,
  entities: CAST, allEntities: EVERYONE, standings, participants: [], notes: '', time: null, placeholders: [],
});

// The cast with an opening each, so an opening pool lists whom it reads at the start.
const WITH_OPENINGS: Entity[] = CAST.map((e) => ({ ...e, openings: [{ id: `${e.id}-hello`, text: 'Hello.', kind: 'action' }] }));
const OVERVIEW = { name: 'Harbor Town', description: '' } as WorldOverview;
const entityOwners = (pool: readonly PoolEntry[]) => pool.flatMap((row) => (row.ownerId && !row.locationId ? [row.ownerId] : []));

const authoredWorld = {
  worldOverview: { name: 'Harbor Town', description: '' } as WorldOverview,
  stats: [], traits: [], locations: LOCATIONS, connections: CONNECTIONS, entities: CAST,
};

/** One reader: the question it asks, and its ids at each place through its own interface. */
interface Reader {
  name: string;
  /** The module's answer this reader must match at `place` while the game reads `book`. */
  answer: (place: GameLocation, book: PositionBook) => { cast: readonly Entity[]; placesOf: PlacesOf };
  read: (place: GameLocation, book: PositionBook) => string[] | Promise<string[]>;
}

const position = (_place: GameLocation, book: PositionBook) => ({ cast: EVERYONE, placesOf: positionsIn(book) });
const authoredPosition = (_place: GameLocation, book: PositionBook) => ({ cast: CAST, placesOf: positionsIn(book) });
const presence = () => ({ cast: CAST, placesOf: presenceIn(WORLD) });

/** The places the narration can bring a visitor from: one Nearby link away. */
const nearbyOf = (place: GameLocation) => nearbyPlaces(place.id, LOCATIONS, CONNECTIONS);

/** The cast the canvas marks with `kind` at `place`, each entity picked in turn with `knownIn` (unset is Nearby). */
const canvasMarks = (knownIn: Entity['knownIn'], kind: PickMark['kind']) => (place: GameLocation) =>
  CAST.filter((entity) => pickMarks({ ...entity, knownIn }, LOCATIONS, CONNECTIONS).get(place.id)?.kind === kind)
    .map((entity) => entity.id);

const READERS: Reader[] = [
  {
    name: 'the turn\'s "who is here", and the game view\'s present ids',
    answer: position,
    read: (place, book) => presentEntityIds(EVERYONE, book, place.id),
  },
  {
    name: 'the live chip scene',
    answer: position,
    read: (place, book) => liveChipScene(liveSources(book), place).presentIds,
  },
  {
    name: 'the live chip scene under a turn box',
    answer: position,
    read: (place, book) => liveChipScene(liveSources(EMPTY_BOOK), place, book).presentIds,
  },
  {
    name: "the game view's scene roster for choices and re-rolls",
    answer: position,
    read: (place, book) => {
      const roster = sceneRosterValues(liveChipScene(liveSources(book), place), place, EVERYONE)('<ENTITIES|markdown>') ?? '';
      const names = [...roster.matchAll(/^- \*\*(.+?)\*\*/gm)].map((m) => m[1]);
      return EVERYONE.filter((e) => names.includes(e.name)).map((e) => e.id);
    },
  },
  {
    name: "the game view's Inventory pass owners after a move",
    answer: position,
    read: (place, book) => inventoryOwnersIn(liveChipScene(liveSources(EMPTY_BOOK), place), place, [], book).map((owner) => owner.id),
  },
  {
    name: "the game view's Inventory pass owners with no move",
    answer: position,
    read: (place, book) => inventoryOwnersIn(liveChipScene(liveSources(book), place), place, []).map((owner) => owner.id),
  },
  {
    name: 'the map roster by location',
    answer: position,
    read: (place, book) => {
      const roster = mapRosterOf({
        entities: CAST, runtime: RUNTIME, ...book, locations: LOCATIONS, connections: CONNECTIONS, met: EVERYONE.map((e) => e.id),
      }, 'square');
      const names = roster[place.id]?.named ?? [];
      return EVERYONE.filter((e) => names.includes(e.name)).map((e) => e.id);
    },
  },
  {
    name: 'the reachable runtime visitors',
    answer: authoredPosition,
    read: (place, book) => selectReachableVisitors(CAST.map((e) => e.name), [place.id], CAST, [], book).map((e) => e.id),
  },
  {
    name: 'the new-game opening draw',
    answer: authoredPosition,
    read: (place, book) => entityOwners(newGamePool({
      pick: { ref: { source: 'none' } }, worldEntities: WITH_OPENINGS, overview: OVERVIEW, locations: LOCATIONS,
      startingLocationId: place.id, placesOf: positionsIn(book), picked: [],
    }).pool),
  },
  {
    // It reads who stood there when the game opened, so a hide made since is no part of its answer.
    name: 'the page-one redraw',
    answer: (_place, book) => ({ cast: CAST, placesOf: positionsIn({ ...book, hides: {} }) }),
    read: (place, book) => entityOwners(openingPool({
      overview: OVERVIEW, entities: WITH_OPENINGS, locations: LOCATIONS, startingLocationId: place.id,
      placesOf: openingPlacesOf(placementOf(book), WITH_OPENINGS, WORLD, place.id),
    })),
  },
  {
    name: 'the authored chip scene',
    answer: (place) => ({ cast: CAST, placesOf: samplePlacement(CAST, WORLD, place.id) }),
    read: (place) => authoredChipScene(authoredWorld, { location: place }).presentIds,
  },
  {
    name: 'the Presence tab',
    answer: presence,
    read: (place) => presenceLines(place.id, CAST, WORLD).map((line) => line.entity.id),
  },
  {
    // The tour points at where the entity begins or a row sends it; Can Also Go only allows a place.
    name: "the authoring tour's entity places",
    answer: () => ({ cast: CAST, placesOf: (entity) => presenceIn(WORLD)(withFirstTraversable(entity, [])) }),
    read: (place) => CAST.filter((entity) => tourEntityPresence({ ...authoredWorld, dictionaries: [], statUpdates: [] } as TourWorld, { entity: entity.id }).includes(place.id)).map((e) => e.id),
  },
  { name: 'the canvas marks under Nearby', answer: presence, read: canvasMarks(undefined, 'routine') },
  { name: 'the canvas marks under Known In picks', answer: presence, read: canvasMarks(['lighthouse'], 'member') },
  {
    name: 'the script hover card',
    answer: () => ({ cast: CAST, placesOf: samplePlacement(CAST, WORLD, sampleStart(LOCATIONS)?.id) }),
    read: (place) => {
      const card = statBoxLookups({ ...authoredWorld, placeholders: [], statGroups: [], traitGroups: [], entityGroups: [], dictionaries: [] })({ owner: null, timing: 'after', self: CARD_SELF });
      return (card.location(place.id)?.present ?? []).map((name) => CAST.find((entity) => entity.name === name)!.id);
    },
  },
  {
    name: 'the Test Bench AI context',
    answer: (place) => ({ cast: CAST, placesOf: samplePlacement(CAST, WORLD, place.id) }),
    read: (place) => {
      const lens = buildLens({ ...authoredWorld, traitGroups: [] }, { personaId: null, locationId: place.id });
      return buildAiContext({ ...authoredWorld, dictionaries: [] }, lens)
        .rosters.find((roster) => roster.scope === 'here')!.entities.map((entity) => entity.id);
    },
  },
  {
    name: 'the Openings tab, with the place as the one start',
    answer: (place) => ({
      cast: CAST,
      placesOf: (entity) => (canStartAt(entity, { locations: onlyStart(place), connections: CONNECTIONS }, place.id, startMinute(null, authoredWorld.worldOverview)) ? [place.id] : []),
    }),
    read: (place) => openingsEditorView({ overview: authoredWorld.worldOverview, entities: withOpenings, locations: onlyStart(place), connections: CONNECTIONS })
      .groups.filter((group) => group.entity && !group.atNoStart).map((group) => group.entity!.id),
  },
  {
    name: 'the Test Bench opening pool, with the place as the one start',
    answer: (place) => ({ cast: CAST, placesOf: samplePlacement(CAST, WORLD, place.id) }),
    read: (place) => {
      const world = { ...authoredWorld, entities: withOpenings, locations: onlyStart(place), traitGroups: [], statUpdates: [], dictionaries: [] };
      const pool = buildOpening(world, buildLens(world, { personaId: null, locationId: null }), primeOpeningRolls(world), { startLocationId: place.id }).pool;
      return pool.flatMap((row) => CAST.filter((entity) => entity.name === row.ownerName).map((entity) => entity.id));
    },
  },
  {
    name: 'a script run with no live positions',
    answer: () => ({ cast: CAST, placesOf: samplePlacement(CAST, WORLD, sampleStart(LOCATIONS)?.id) }),
    read: async (place) => {
      const state = standaloneStateOf(authoredWorld, undefined, { positions: {}, genericPositions: {} });
      const code = `return locations.${place.name}.present.map((entity) => entity.name).join(',');`;
      const out = await snapshotOf(state).run({ home: { kind: 'tool' }, timing: 'before', code, args: {}, readOnly: true });
      return (out.reply ? out.reply.split(',') : []).map((name) => CAST.find((entity) => entity.name === name)!.id);
    },
  },
];

/** The fixture with `place` as its one starting location. */
function onlyStart(place: GameLocation): GameLocation[] {
  return LOCATIONS.map((l) => ({ ...l, isStarting: l.id === place.id }));
}

/** The cast, each with one opening, so the Openings readers list it. */
const withOpenings: Entity[] = CAST.map((entity) => ({ ...entity, openings: [{ id: `o-${entity.id}`, text: `${entity.name}.`, kind: 'action' }] }));

/** A reader over several places at once: the module's ids across them, against the reader's own. */
interface ScopeReader {
  name: string;
  places: (place: GameLocation) => string[];
  read: (place: GameLocation, book: PositionBook) => string[];
}

const childrenOf = (place: GameLocation) => LOCATIONS.filter((l) => l.parentId === place.id).map((l) => l.id);
const liveScope = (book: PositionBook) => liveChipScene(liveSources(book), null);

const SCOPE_READERS: ScopeReader[] = [
  {
    name: 'the sub-location entities of the Entities chip',
    places: childrenOf,
    read: (place, book) => sublocationEntityIds(place, LOCATIONS, CONNECTIONS, CAST, liveScope(book).placesOf),
  },
  {
    name: 'the reachable entities of the Entities chip',
    places: nearbyOf,
    read: (place, book) => reachableEntityIds(place, LOCATIONS, CONNECTIONS, CAST, liveScope(book).placesOf),
  },
];

describe('every reader agrees with Entity Places', () => {
  it('runs on a book where everyone stands somewhere and no place is empty but the lighthouse', () => {
    for (const entity of EVERYONE) expect(positionsIn(BOOK)(entity), entity.id).not.toEqual([]);
    const occupied = new Set(EVERYONE.flatMap((entity) => positionsIn(BOOK)(entity)));
    expect(LOCATIONS.filter((l) => !occupied.has(l.id)).map((l) => l.id)).toEqual(['lighthouse']);
  });

  it('runs on a second book where the baker and the gulls stand nowhere, though each stores a list', () => {
    for (const id of ['baker', 'gulls']) {
      const entity = CAST.find((e) => e.id === id)!;
      expect(entity.locations?.length, id).toBeGreaterThan(0);
      expect(positionsIn(UNPLACED)(entity), id).toEqual([]);
    }
  });

  describe.each(BOOKS)('with $name', ({ book }) => {
    describe.each(READERS)('$name', ({ answer, read }) => {
      it.each(LOCATIONS)('at $id', async (place) => {
        const { cast, placesOf } = answer(place, book);
        expect(await read(place, book)).toEqual(idsAt(place.id, cast, placesOf));
      });
    });

    describe.each(SCOPE_READERS)('$name', ({ places, read }) => {
      it.each(LOCATIONS)('from $id', (place) => {
        expect(read(place, book)).toEqual(idsAtAny(places(place), CAST, positionsIn(book)));
      });
    });
  });
});

describe('the narration visitor additions agree with Entity Places', () => {
  const engine = positionWorld(castCourses(CAST), NOON, 'square', LOCATIONS, CONNECTIONS, () => 0, 'square');
  const prose = `${CAST.map((e) => e.name).join(' and ')} come over.`;

  it('runs on a book where the narration brings the friar from the chapel to the square', () => {
    const after = selectVisitorAdditions({ prose, entities: CAST, allEntities: EVERYONE, location: LOCATIONS[0], book: BOOK, world: engine });
    expect([BOOK.positions.friar, after.positions.friar]).toEqual(['chapel', 'square']);
  });

  describe.each(BOOKS)('with $name', ({ book }) => {
    it.each(LOCATIONS)('brings to $id only those whose Position was one Nearby link away', (place) => {
      const after = selectVisitorAdditions({ prose, entities: CAST, allEntities: EVERYONE, location: place, book, world: engine });
      const pulled = CAST.filter((e) => after.positions[e.id] === place.id && book.positions[e.id] !== place.id).map((e) => e.id);
      const nearby = idsAtAny(nearbyOf(place), CAST, positionsIn(book));
      const here = idsAt(place.id, CAST, positionsIn(book));
      expect(pulled.filter((id) => !nearby.includes(id) || here.includes(id))).toEqual([]);
    });
  });
});

describe('the script snapshot agrees with Entity Places', () => {
  const persona: PersonaRef = { source: 'none' };
  const world = { traits: [], traitGroups: [], entities: CAST };
  const state = (book: PositionBook): SandboxState => ({
    stats: [], enabled: {}, clock: { deltaHours: 1, elapsedHours: 1 },
    ownerTraits: {
      acquired: [], disabledTraitIds: [], appliedValues: {}, entities: CAST, library: [], discovered: RUNTIME,
      world: { traits: [], groups: [], entities: CAST, persona, ...inPlayOwners(world, persona, []) },
    },
    places: { locations: LOCATIONS, location: { id: 'square', name: 'square' } },
    ...scriptPlaces(book, positionWorld(castCourses(CAST), NOON, 'square', LOCATIONS, CONNECTIONS, () => 0, 'square')),
    resolveText: (text) => text,
  });
  const PRESENT = `return ${JSON.stringify(LOCATIONS.map((l) => l.name))}.map((name) => locations[name].present.map((e) => e.id));`;

  it.each(BOOKS)('lists who stands at each place with $name', async ({ book }) => {
    const result = await snapshotOf(state(book)).run({ home: { kind: 'tool' }, timing: 'after', code: PRESENT, args: {} });
    expect(result.error).toBeNull();
    expect(JSON.parse(result.reply ?? 'null')).toEqual(LOCATIONS.map((l) => idsAt(l.id, EVERYONE, positionsIn(book))));
  });
});

describe('a carry into another world agrees with Entity Places', () => {
  // The harbor town has a mill and a quay; the carry maps the square and the bakery to the mill, the docks to the quay.
  const HARBOR: PlacesWorld = {
    locations: [loc('mill', { isStarting: true }), loc('quay')],
    connections: [{ id: 'mill-lane', a: 'mill', b: 'quay', aToB: {}, bToA: {} }],
  };
  const MAP = { square: 'mill', bakery: 'mill', docks: 'quay' };

  it('leaves every entity with a kind a Presence and named places of the new world only', () => {
    const harbor = new Set(HARBOR.locations.map((l) => l.id));
    for (const entity of CAST.filter((e) => e.kind)) {
      const carried = placedIn(entity, MAP);
      expect(presenceIn(HARBOR)(carried), entity.id).not.toEqual([]);
      expect(namedPlacesOf(carried).filter((place) => !harbor.has(place)), entity.id).toEqual([]);
    }
  });
});

describe('the Test Bench rules agree with Presence', () => {
  const found = (ruleId: string, world: RuleWorld = { ...authoredWorld, statUpdates: [], dictionaries: [], placeholders: [] }) =>
    runRules(world).filter((f) => f.ruleId === ruleId);

  it('"location has no entities" flags the places no entity can be', () => {
    const empty = LOCATIONS.filter((l) => !CAST.some((entity) => presenceIn(WORLD)(entity).includes(l.id))).map((l) => l.id);
    expect(found('location-no-entities').map((f) => f.items[0].id)).toEqual(empty);
  });

  it('"placed in no location" flags the entities with an empty Presence', () => {
    const stranded: Entity = { id: 'ghost', name: 'Ghost', kind: 'unique', routines: oneRoutine([], []) };
    const world = { ...authoredWorld, entities: [...CAST, stranded], statUpdates: [], dictionaries: [], placeholders: [] };
    expect(found('entity-nowhere', world).map((f) => f.items[0].id)).toEqual(['ghost']);
  });

  it('"entity-row-unreachable" flags the row place Presence leaves out', () => {
    const [flag] = found('entity-row-unreachable');
    expect(flag.items[0].id).toBe('baker');
    expect(flag.message).toContain('lighthouse');
    expect(presenceIn(WORLD)(CAST.find((e) => e.id === 'baker')!)).not.toContain('lighthouse');
    expect(found('entity-row-unreachable')).toHaveLength(1);
  });

  it('"entity-location-orphan" flags a named place the world lacks, which Presence leaves out', () => {
    const lost: Entity = { id: 'lost', name: 'Lost', kind: 'unique', routines: oneRoutine([{ id: 'l1', place: 'gone', weight: 1, schedule: [] }], []) };
    const world = { ...authoredWorld, entities: [...CAST, lost], statUpdates: [], dictionaries: [], placeholders: [] };
    expect(found('entity-location-orphan', world).map((f) => f.items[0].id)).toEqual(['lost']);
    expect(presenceIn(WORLD)(lost)).toEqual([]);
    expect(found('entity-nowhere', world)).toEqual([]);
  });
});

describe("Morphie's readers agree with Entity Places", () => {
  const index = buildWorldIndex({ ...authoredWorld, dictionaries: [] });
  /** The ids whose World Index page lists `place` under Can Be At. Location names are their ids here. */
  const indexedAt = (place: GameLocation) => CAST.filter((entity) => index.sectionsOf({ kind: 'world', worldKind: 'entity', id: entity.id, name: entity.name })
    .some((section) => section.markdown.split('**Can Be At:**\n')[1]?.split('\n').some((line) => line.startsWith(`- ${place.name}:`))))
    .map((entity) => entity.id);

  /** The ids the World Index page of `place` lists under Entities Here. */
  const hereAt = (place: GameLocation) => {
    const md = index.sectionsOf({ kind: 'world', worldKind: 'location', id: place.id, name: place.name }).map((s) => s.markdown).join('\n\n');
    const names = (md.split('**Entities Here:**\n')[1]?.split('\n\n')[0].split('\n') ?? []).map((line) => line.slice(2).split(':')[0]);
    return CAST.filter((entity) => names.includes(entity.name)).map((entity) => entity.id);
  };

  // A game where the player met everyone and walked everywhere, with the book's Positions. The player view reads
  // only these fields of a snapshot, so the rest stay unset.
  const current = (book: PositionBook) => ({
    metEntities: CAST.map((entity) => entity.id), locationId: 'square', visibleEntities: [], globalStats: [], globalTraits: [],
    disabledTraitIds: [], itemInstances: [], entityPositions: book.positions, genericStates: book.generics, entityHides: book.hides,
  } as unknown as GameState);
  const view: PlayerView = {
    entities: CAST.map((entity) => ({ kind: 'entity', id: entity.id, name: entity.name, description: '' })),
    locations: LOCATIONS.map((l) => ({ kind: 'location', id: l.id, name: l.name, description: '' })), items: [], stats: [], traits: [],
  };
  const cut = (book: PositionBook) => playerViewWorld(
    { ...authoredWorld, statGroups: [], traitGroups: [], entityGroups: [], placeholders: [], placeholderGroups: [], dictionaries: [] },
    { view, current: current(book) },
  );

  it.each(LOCATIONS)("the world index's Can Be At, at $id, reads Presence", (place) => {
    expect(indexedAt(place)).toEqual(idsAt(place.id, CAST, presenceIn(WORLD)));
  });

  it.each(LOCATIONS)("the world index's Entities Here, at $id, reads Presence", (place) => {
    expect(hereAt(place)).toEqual(idsAt(place.id, CAST, presenceIn(WORLD)));
  });

  describe.each(BOOKS)("the player view's places with $name", ({ book }) => {
    it.each(LOCATIONS)('at $id read Position', (place) => {
      // A script run reads each met instance's places from the view's live places, as the sandbox snapshot does.
      const { entities, livePlaces } = cut(book);
      const placesOf: PlacesOf = (entity) => positionAmong(entity, livePlaces?.positions ?? {}, livePlaces?.genericPositions ?? {}, livePlaces?.hides ?? {});
      expect(idsAt(place.id, entities, placesOf)).toEqual(idsAt(place.id, CAST, positionsIn(book)));
    });
  });
});

describe('the persona start readers agree with Start places', () => {
  const PERSONAS: Entity[] = CAST.map((entity) => ({ ...entity, persona: true }));
  const WORLDS = [
    { name: 'the square flagged', locations: LOCATIONS },
    { name: 'no place flagged', locations: LOCATIONS.map((l) => ({ ...l, isStarting: false })) },
  ];
  const ids = (locations: readonly GameLocation[]) => locations.map((l) => l.id);

  describe.each(WORLDS)('with $name', ({ locations }) => {
    const context = { worldEntities: PERSONAS, locations };
    const benchWorld = { ...authoredWorld, entities: PERSONAS, locations, traitGroups: [], statUpdates: [], dictionaries: [] };
    const ref = (persona: Entity): PersonaRef => ({ source: 'world', entityId: persona.id });

    it.each(PERSONAS)('Enter World offers $id the flagged places and its Start places, in world order', (persona) => {
      const begins = startPlacesOf(persona, { locations });
      expect(ids(offeredStartLocations(ref(persona), context)))
        .toEqual(ids(locations.filter((l) => l.isStarting || begins.includes(l.id))));
    });

    it.each(PERSONAS)('the Test Bench offers and preselects for $id what Enter World does', (persona) => {
      const offered = ids(offeredStartLocations(ref(persona), context));
      expect(offered).not.toEqual([]);
      const lens = buildLens(benchWorld, { personaId: persona.id, locationId: null });
      expect(buildOpening(benchWorld, lens, primeOpeningRolls(benchWorld)).starts.map((s) => s.id)).toEqual(offered);
      const picked = locationForPersonaPick({ ref: ref(persona), current: null, locationChosen: false, ...context }).locationId;
      expect(lensWithPersona(benchWorld, EMPTY_LENS, persona.id).locationId).toBe(picked);
    });

    it.each(PERSONAS)('the starts met check under $id meets at its Start places and their parents', (persona) => {
      const begins = startPlacesOf(persona, { locations });
      for (const place of locations) {
        const stranger: Entity = { id: 'watcher', name: 'Watcher', strangerName: 'Someone', knownIn: [place.id] };
        const expected = begins.some((at) => at === place.id || locations.find((l) => l.id === at)?.parentId === place.id);
        expect(startsMet(stranger, persona, locations), place.id).toBe(expected);
      }
    });
  });
});
