import { describe, expect, it } from 'vitest';
import type { Entity, EntityHides, GameLocation, WorldOverview } from '@/types';
import { hidesAfterUndo, namedHidden, withHide, withStateHides } from '@/lib/entityHides';
import { shownGenerics } from '@/lib/entityPlaces';
import { presentEntityIds } from '@/lib/entityPresence';
import { castCourses } from '@/lib/entityKind';
import { EMPTY_BOOK, runtimeCourse, type PositionBook } from '@/lib/positionEngine';
import { placeAll, positionWorld, scriptPlaces, withPlayerAt } from '@/lib/positionPlay';
import { computePresence } from '@/lib/presence';
import { reachableEntityIds } from '@/lib/locationContext';
import { liveChipScene, type LiveSceneSources } from '@/lib/chipValues/liveScene';
import { standaloneStateOf } from '@/lib/openingState';
import { snapshotOf } from '@/lib/sandboxSnapshot';
import { entityMoveSubjects } from '@/lib/entityFollowing';
import { mapRosterOf } from '@/test/mapRosterOf';
import { oneRoutine } from '@/test/routines';
import { NOON, start } from '@/test/entityKindFixture';

/** Hides: every reader of a present entity leaves a hidden one out, and the record drops a Hide that ended. */

// The player stands in the hall. The yard is linked to it.
const LOCATIONS: GameLocation[] = [{ id: 'hall', name: 'Hall', isStarting: true }, { id: 'yard', name: 'Yard' }];
const CONNECTIONS = [{ id: 'door', a: 'hall', b: 'yard', aToB: {}, bToA: {} }];

const KEEPER: Entity = { id: 'keeper', name: 'Keeper', kind: 'unique', routines: oneRoutine([start('hall')], []) };
const CROWS: Entity = { id: 'crows', name: 'Crows', kind: 'generic', routines: oneRoutine([start('hall'), start('yard')]) };
const MET = { entity: { id: 'sailor', name: 'Sailor' }, locationId: 'hall', sourceTurnId: 't-1' };
const SAILOR = MET.entity as Entity;
// No kind: it stands by its membership, outside the engine.
const STATUE: Entity = { id: 'statue', name: 'Statue', locations: ['hall', 'yard'] };
const AUTHORED = [KEEPER, CROWS, STATUE];
const EVERYONE = [...AUTHORED, SAILOR];

const worldAt = (playerAt: string) => positionWorld([...castCourses(AUTHORED), runtimeCourse(MET)!], NOON, playerAt, LOCATIONS, CONNECTIONS, () => 0);
const BOOK = placeAll(EMPTY_BOOK, worldAt('hall'));
const hiding = (hides: EntityHides): PositionBook => ({ ...BOOK, hides });

const sources = (standings: PositionBook): LiveSceneSources => ({
  overview: '', stats: [], statPlacement: { groups: [], authored: [] }, traits: [], traitGroups: [],
  resolve: (text) => text, resolveTrait: (_t, text) => text, resolveEntity: (_e, text) => text,
  persona: null, location: null, locations: LOCATIONS, connections: CONNECTIONS,
  entities: AUTHORED, allEntities: EVERYONE, standings, participants: [], notes: '', time: null, placeholders: [],
});
const place = (id: string) => LOCATIONS.find((l) => l.id === id)!;
const presenceFrom = (book: PositionBook, at: string) => computePresence({
  entities: AUTHORED, runtime: [SAILOR], positions: book.positions, generics: book.generics, hides: book.hides, followers: [], persona: null,
  met: [], strangerAliases: {}, turns: [], locationId: at, locations: LOCATIONS, connections: CONNECTIONS,
});

/** Each reader's ids at a place, read off the book. */
const READERS: { name: string; at: (book: PositionBook, at: string) => string[] | Promise<string[]> }[] = [
  { name: 'the here roster', at: (book, at) => presentEntityIds(EVERYONE, book, at) },
  { name: 'nearby, read from the other place', at: (book, at) => reachableEntityIds(
    place(at === 'hall' ? 'yard' : 'hall'), LOCATIONS, CONNECTIONS, EVERYONE, liveChipScene(sources(book), null).placesOf,
  ) },
  { name: "the AI's scene values", at: (book, at) => liveChipScene(sources(book), place(at)).presentIds },
  { name: "the AI's scene values under a turn box", at: (book, at) => liveChipScene(sources(EMPTY_BOOK), place(at), book).presentIds },
  { name: "the map's cast", at: (book, at) => {
    const named = mapRosterOf({
      entities: AUTHORED, runtime: [SAILOR], positions: book.positions, generics: book.generics, hides: book.hides,
      locations: LOCATIONS, connections: CONNECTIONS, met: EVERYONE.map((e) => e.id),
    }, 'hall')[at]?.named ?? [];
    return EVERYONE.filter((e) => named.includes(e.name)).map((e) => e.id);
  } },
  { name: "a script's present list", at: async (book, at) => {
    const world = { worldOverview: { name: 'Keep', description: '' } as WorldOverview, stats: [], traits: [], locations: LOCATIONS, connections: CONNECTIONS, entities: EVERYONE };
    const code = `return locations.${place(at).name}.present.map((entity) => entity.name).join(',');`;
    const out = await snapshotOf(standaloneStateOf(world, undefined, scriptPlaces(book, worldAt('hall'))))
      .run({ home: { kind: 'tool' }, timing: 'before', code, args: {}, readOnly: true });
    return (out.reply ? out.reply.split(',') : []).map((name) => EVERYONE.find((e) => e.name === name)!.id);
  } },
];

const CASES = [
  { name: 'a Unique entity', id: 'keeper', elsewhere: false },
  { name: 'a Generic entity', id: 'crows', elsewhere: true },
  { name: 'a runtime character', id: 'sailor', elsewhere: false },
  { name: 'an entity with no kind', id: 'statue', elsewhere: true },
];

describe('an entity the player hides', () => {
  describe.each(CASES)('$name', ({ id, elsewhere }) => {
    it.each(READERS)('is missing from $name where it is hidden, and from there alone', async ({ at }) => {
      expect(await at(BOOK, 'hall')).toContain(id);
      const hidden = hiding({ [id]: 'hall' });
      expect(await at(hidden, 'hall')).not.toContain(id);
      expect((await at(hidden, 'yard')).includes(id)).toBe(elsewhere);
      // Everyone else stays.
      expect(await at(hidden, 'hall')).toEqual((await at(BOOK, 'hall')).filter((other) => other !== id));
    });

    it('stays met and known, and keeps its Look Around place with a hidden mark, out of the scene', () => {
      const shown = presenceFrom(BOOK, 'hall');
      const hidden = presenceFrom(hiding({ [id]: 'hall' }), 'hall');
      for (const set of ['met', 'known'] as const) expect(hidden[set].map((p) => p.entity.id)).toEqual(shown[set].map((p) => p.entity.id));
      expect(hidden.lookAround.map((p) => p.entity.id)).toEqual(shown.lookAround.map((p) => p.entity.id));
      expect(hidden.lookAround.filter((p) => p.hidden).map((p) => p.entity.id)).toEqual([id]);
      expect(hidden.byId.get(id)).toMatchObject({ inScene: false });
      expect(hidden.byId.get(id)!.where).not.toBe('here');
    });

    it('shows again once the player leaves and returns', () => {
      const left = placeAll(hiding({ [id]: 'hall' }), worldAt('yard'));
      expect(left.hides).toEqual({});
      expect(presentEntityIds(EVERYONE, placeAll(left, worldAt('hall')), 'hall')).toContain(id);
    });

    it('stays hidden through an engine step in the same place', () => {
      expect(placeAll(hiding({ [id]: 'hall' }), worldAt('hall')).hides).toEqual({ [id]: 'hall' });
    });
  });

  it('is never asked whether it moves, though it stands here', () => {
    const asked = (book: PositionBook) => entityMoveSubjects([KEEPER], book, 'hall', worldAt('hall')).map((e) => e.id);
    expect(asked(BOOK)).toContain('keeper');
    expect(asked(hiding({ keeper: 'hall' }))).not.toContain('keeper');
  });

  it('gives a script no location, and no body of a Generic entity there', async () => {
    const places = scriptPlaces(hiding({ keeper: 'hall', crows: 'hall' }), worldAt('hall'));
    const world = { worldOverview: { name: 'Keep', description: '' } as WorldOverview, stats: [], traits: [], locations: LOCATIONS, connections: CONNECTIONS, entities: EVERYONE };
    const out = await snapshotOf(standaloneStateOf(world, undefined, places))
      .run({ home: { kind: 'tool' }, timing: 'before', code: 'return "[" + entities.Keeper.location + "]";', args: {}, readOnly: true });
    expect(out.reply).toBe('[]');
    const bodies = Object.values(shownGenerics(hiding({ crows: 'hall' })).crows).map((instance) => instance.position);
    expect(bodies.sort()).toEqual(['yard', undefined]);
  });
});

describe('a hidden Generic entity', () => {
  it('stays hidden at that place when another copy arrives there', () => {
    const arrived: PositionBook = {
      ...hiding({ crows: 'hall' }),
      generics: { crows: Object.fromEntries(Object.entries(BOOK.generics.crows).map(([id, state]) => [id, { ...state, position: 'hall' }])) },
    };
    expect(presentEntityIds(EVERYONE, arrived, 'hall')).not.toContain('crows');
  });

  it('ends its hide when its last copy leaves the place, and only then', () => {
    const at = (hall: string, yard: string): PositionBook => ({
      ...hiding({ crows: 'hall' }),
      generics: { crows: { 'at-hall': { ...BOOK.generics.crows['at-hall'], position: hall }, 'at-yard': { ...BOOK.generics.crows['at-yard'], position: yard } } },
    });
    // Nobody is walked here: the books hold the places, and the undo rule reads them as they are.
    const drop = (book: PositionBook) => hidesAfterUndo({ locationId: 'hall', entityHides: book.hides }, { locationId: 'hall' }, book, worldAt('hall'));
    expect(drop(at('hall', 'yard'))).toEqual({ crows: 'hall' });
    expect(drop(at('yard', 'hall'))).toEqual({ crows: 'hall' });
    expect(drop(at('yard', 'yard'))).toEqual({});
  });
});

describe('the Hides after an undo', () => {
  const at = (locationId: string, entityHides?: EntityHides) => ({ locationId, ...(entityHides && { entityHides }) });

  it('are the live ones where the player stays', () => {
    expect(hidesAfterUndo(at('hall', { keeper: 'hall' }), at('hall', { crows: 'hall' }), BOOK, worldAt('hall'))).toEqual({ keeper: 'hall' });
    expect(hidesAfterUndo(at('hall'), at('hall', { crows: 'hall' }), BOOK, worldAt('hall'))).toEqual({});
  });

  it('are the ones from before an undone travel', () => {
    const back = withPlayerAt(worldAt('yard'), 'hall');
    expect(hidesAfterUndo(at('yard', { crows: 'yard' }), at('hall', { keeper: 'hall' }), BOOK, back)).toEqual({ keeper: 'hall' });
  });

  it('drop one whose entity the undo takes elsewhere', () => {
    const away: PositionBook = { ...BOOK, positions: { ...BOOK.positions, keeper: 'yard' } };
    expect(hidesAfterUndo(at('hall', { keeper: 'hall', statue: 'hall' }), at('hall'), away, worldAt('hall'))).toEqual({ statue: 'hall' });
  });
});

describe('the hide record', () => {
  it('hides and shows one entity, and leaves the rest', () => {
    const one = withHide({ crows: 'hall' }, 'keeper', 'hall');
    expect(one).toEqual({ crows: 'hall', keeper: 'hall' });
    expect(withHide(one, 'keeper', null)).toEqual({ crows: 'hall' });
  });

  it('is no field in a state when nobody is hidden', () => {
    const state = withStateHides({ entityHides: { keeper: 'hall' } } as never, {});
    expect('entityHides' in state).toBe(false);
  });
});

describe('a Hide the action names', () => {
  const emily: Entity = { id: 'emily', name: 'Emily Foster', strangerName: 'a hooded woman' };
  const bram: Entity = { id: 'bram', name: 'Bram' };
  const cast = [emily, bram];
  const named = (action: string, labels: Record<string, string> = {}, hides: EntityHides = { emily: 'hall', bram: 'hall' }) =>
    namedHidden(action, hides, 'hall', cast, labels);

  it.each([
    ['the name in lowercase', 'i ask bram about the tide', ['bram']],
    ['one distinctive word of the name', 'i wave at emily', ['emily']],
    ['the Stranger Name with another article', 'i greet the hooded woman', ['emily']],
    ['nobody', 'i look around', []],
  ])('ends for %s', (_case, action, ids) => {
    expect(named(action)).toEqual(ids);
  });

  it('ends for the story alias the row shows, beside the true name', () => {
    expect(named('i follow the tall diver', { emily: 'a tall diver' })).toEqual(['emily']);
    expect(named('i follow emily foster', { emily: 'a tall diver' })).toEqual(['emily']);
  });

  it('is left alone when the entity is hidden elsewhere or not at all', () => {
    expect(named('bram, emily', {}, { bram: 'yard' })).toEqual([]);
  });
});
