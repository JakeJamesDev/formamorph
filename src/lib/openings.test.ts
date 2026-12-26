import { describe, it, expect } from 'vitest';
import { OPENING_SCENE_CUE } from '@/components/game/GamePrompts';
import type { Connection, Daypart, Entity, EntityStart, GameLocation, Opening, ScheduleAction, WeatherKind, WorldOverview } from '@/types';
import { PLAYER_START } from '@/lib/playerStart';
import {
  addOpening, DEFAULT_OPENING, drawOpening, drawPoolEntry, openingOwner, isOpeningFieldKey, moveOpening, openingChances, openingFieldKey, openingsEditorView,
  drawUnseenOpening, hasAuthoredOpenings, openingPool, poolKey, remintOpenings, openingTexts, removeOpening, resolveOpening, setOpeningKind,
  othersNeverDraw, ownerOpeningRows, setOpeningText, setOpeningWeight, authoredStartHour, setOpeningTime,
  applyResolvedStart, resolveStart, setOpeningWeather,
} from './openings';
import { AS_LISTED } from '@/test/asListed';
import { oneRoutine } from '@/test/routines';

/** Mulberry32: a small seeded source, so a draw test is repeatable without mocking a global. */
const seeded = (seed: number) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const action = (id: string, text = `Opening ${id}.`): Opening => ({ id, text, kind: 'action' });

describe('the start hour an author sets', () => {
  const timed: Opening = { ...action('t'), time: 'night' };

  it('takes the drawn opening first, stored as the daypart start hour', () => {
    expect(authoredStartHour(timed, overview({ defaultTime: 'morning' }))).toBe(20);
  });

  it('falls back to the world Default Time when the opening sets none', () => {
    expect(authoredStartHour(action('a'), overview({ defaultTime: 'morning' }))).toBe(8);
    expect(authoredStartHour(DEFAULT_OPENING, overview({ defaultTime: 'dawn' }))).toBe(6);
  });

  it('is null with neither, leaving the opening-time pass to read page one', () => {
    expect(authoredStartHour(action('a'), overview())).toBeNull();
    expect(authoredStartHour(null, undefined)).toBeNull();
  });

  describe('the start New Game and a redraw both resolve', () => {
    const world = (extra: Partial<WorldOverview> = {}) =>
      overview({ weather: { allowed: ['clear', 'rain', 'storm'] }, ...extra });
    /** The game's setters, recording what a start wrote. */
    const game = (hour: number | null = null, weather: WeatherKind = 'clear') => {
      const state: { hour: number | null; weather: WeatherKind; weatherSet?: boolean } = { hour, weather };
      return {
        state,
        set: { setStartHour: (h: number | null) => { state.hour = h; }, setWeather: (w: WeatherKind) => { state.weather = w; }, setStartWeatherSet: (s: boolean) => { state.weatherSet = s; } },
      };
    };

    it('saves the Opening Weather, then Default Weather, then Clear', () => {
      const storm: Opening = { ...action('s'), weather: 'storm' };
      const ov = world({ weather: { allowed: ['clear', 'rain', 'storm'], defaultWeather: 'rain' } });
      const a = game();
      applyResolvedStart(storm, ov, a.set);
      expect(a.state.weather).toBe('storm');
      const b = game();
      applyResolvedStart(action('plain'), ov, b.set);
      expect(b.state.weather).toBe('rain');
      const c = game();
      applyResolvedStart(action('plain'), world(), c.set);
      expect(c.state.weather).toBe('clear');
    });

    it('returns an unset weather as null, so the page-one read can plan from it', () => {
      expect(resolveStart(action('plain'), world())).toEqual({ startHour: null, weather: null });
      expect(resolveStart({ ...action('t'), time: 'night', weather: 'rain' }, world()))
        .toEqual({ startHour: 20, weather: 'rain' });
    });

    it('resolves a redraw again, so the old page one weather and hour never carry over', () => {
      const ov = world({ defaultTime: undefined });
      const g = game();
      applyResolvedStart({ ...action('first'), weather: 'storm', time: 'night' }, ov, g.set);
      expect(g.state).toEqual({ hour: 20, weather: 'storm', weatherSet: true });
      applyResolvedStart(action('second'), ov, g.set);
      expect(g.state).toEqual({ hour: null, weather: 'clear', weatherSet: false });
    });

    it('writes Clear while Weather is off, whatever an Opening still holds', () => {
      const g = game(null, 'rain');
      applyResolvedStart({ ...action('s'), weather: 'storm' }, overview(), g.set);
      expect(g.state.weather).toBe('clear');
    });
  });

  it('sets and clears one row weather, leaving the other rows alone', () => {
    const owner = { openings: [action('a'), action('b')] };
    const set = setOpeningWeather(owner, 'a', 'snow').openings ?? [];
    expect(set.map((o) => o.weather)).toEqual(['snow', undefined]);
    const cleared = setOpeningWeather({ openings: set }, 'a', null).openings ?? [];
    expect('weather' in cleared[0]).toBe(false);
  });

  it('sets and clears one row time, leaving the other rows alone', () => {
    const owner = { openings: [action('a'), action('b')] };
    const set = setOpeningTime(owner, 'a', 'evening').openings ?? [];
    expect(set.map((o) => o.time)).toEqual(['evening', undefined]);
    const cleared = setOpeningTime({ openings: set }, 'a', null).openings ?? [];
    expect('time' in cleared[0]).toBe(false);
  });
});

const overview = (over: Partial<WorldOverview> = {}): WorldOverview => ({
  name: 'W', description: '', author: '', thumbnail: null, bgm: null,
  systemPrompt: '', tags: [], ...over,
});

/** A world saved by an older build, still carrying the removed off flag. */
const storedOff = (ov: WorldOverview): WorldOverview => ({ ...ov, openingsEnabled: false } as WorldOverview);

/** How often each opening comes up over many seeded draws. */
const tally = (ov: WorldOverview, draws = 20000, seed = 7) => {
  const random = seeded(seed);
  const pool = openingPool({ placesOf: AS_LISTED, overview: ov });
  const counts: Record<string, number> = {};
  for (let i = 0; i < draws; i++) {
    const id = drawOpening(pool, random).id;
    counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
};

describe('the draw', () => {
  it('returns the shipped default Opening Action for an empty pool', () => {
    for (const ov of [overview(), overview({ openings: [] }), null, undefined]) {
      expect(resolveOpening(ov, seeded(1))).toEqual(DEFAULT_OPENING);
    }
    expect(DEFAULT_OPENING).toMatchObject({ kind: 'action', text: OPENING_SCENE_CUE });
  });

  it('draws an authored opening whatever a stored off flag says', () => {
    const ov = storedOff(overview({ openings: [action('a')] }));
    expect(resolveOpening(ov, seeded(1)).id).toBe('a');
  });

  it('reads whether an owner has written an opening, counting a benched row', () => {
    expect(hasAuthoredOpenings({ openings: [action('a')] })).toBe(true);
    // Weight 0 benches one row, not the list, so it still counts as written.
    expect(hasAuthoredOpenings({ openings: [action('a')], openingWeights: { a: 0 } })).toBe(true);
    expect(hasAuthoredOpenings(undefined)).toBe(false);
    expect(hasAuthoredOpenings({ openings: [] })).toBe(false);
    expect(hasAuthoredOpenings({ openings: [action('a', '   ')] })).toBe(false);
  });

  it('leaves out Others rows that never draw, and keeps Self rows', () => {
    const self = { ...action('s'), self: true as const };
    expect(hasAuthoredOpenings({ customPersona: true, openings: [action('a')] })).toBe(false);
    expect(hasAuthoredOpenings({ persona: true, personaOnly: true, openings: [action('a')] })).toBe(false);
    expect(hasAuthoredOpenings({ customPersona: true, openings: [action('a'), self] })).toBe(true);
    expect(hasAuthoredOpenings({ persona: true, openings: [action('a')] })).toBe(true);
  });

  it('draws the default for a world with no opening anywhere, and an authored one once it exists', () => {
    expect(resolveOpening(overview(), seeded(1))).toEqual(DEFAULT_OPENING);
    expect(resolveOpening(overview({ openings: [action('a', '   ')] }), seeded(1))).toEqual(DEFAULT_OPENING);
    expect(resolveOpening(overview({ openings: [action('a')] }), seeded(1)).id).toBe('a');
  });

  it('returns the default when every row weighs 0', () => {
    const ov = overview({ openings: [action('a'), action('b')], openingWeights: { a: 0, b: 0 } });
    expect(resolveOpening(ov, seeded(1))).toEqual(DEFAULT_OPENING);
  });

  it('never draws a weight 0 row', () => {
    const counts = tally(overview({ openings: [action('a'), action('b')], openingWeights: { b: 0 } }));
    expect(counts).toEqual({ a: 20000 });
  });

  it('never draws a blank row', () => {
    const ov = overview({ openings: [action('a', '  \n '), action('b')] });
    expect(tally(ov)).toEqual({ b: 20000 });
    expect(resolveOpening(overview({ openings: [action('a', '')] }), seeded(1))).toEqual(DEFAULT_OPENING);
  });

  it('draws by weight, with a missing weight counting as 1', () => {
    const counts = tally(overview({ openings: [action('a'), action('b'), action('c')], openingWeights: { b: 3 } }));
    // Expected shares 1:3:1 of 20000 draws.
    expect(counts.a / 20000).toBeCloseTo(0.2, 1);
    expect(counts.b / 20000).toBeCloseTo(0.6, 1);
    expect(counts.c / 20000).toBeCloseTo(0.2, 1);
  });

  it('maps the random source onto the rows in authored order', () => {
    const pool = openingPool({ placesOf: AS_LISTED, overview: overview({ openings: [action('a'), action('b')], openingWeights: { a: 3 } }) });
    expect(drawOpening(pool, () => 0).id).toBe('a');
    expect(drawOpening(pool, () => 0.74).id).toBe('a');
    expect(drawOpening(pool, () => 0.76).id).toBe('b');
    expect(drawOpening(pool, () => 0.999).id).toBe('b');
  });
});

describe('the no-repeat draw', () => {
  const pool = (ids: string[], weights?: Record<string, number>) =>
    openingPool({ placesOf: AS_LISTED, overview: overview({ openings: ids.map((id) => action(id)), openingWeights: weights }) });
  /** The shown-list key of the world's own row `id`. */
  const k = (id: string) => poolKey({ ownerId: null, opening: action(id), weight: 1 });
  const ks = (...ids: string[]) => ids.map(k);

  it('shows every opening once before any repeats, whatever the weights', () => {
    const rows = pool(['a', 'b', 'c', 'd'], { a: 50 });
    for (let seed = 1; seed <= 25; seed++) {
      const random = seeded(seed);
      let shown: string[] = [];
      for (let i = 0; i < 4; i++) shown = drawUnseenOpening(rows, shown, random).shown;
      expect([...shown].sort()).toEqual(ks('a', 'b', 'c', 'd').sort());
    }
  });

  it('draws the unseen rows by weight', () => {
    const rows = pool(['a', 'b', 'c'], { c: 3 });
    const random = seeded(3);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 8000; i++) {
      const id = drawUnseenOpening(rows, ks('a'), random).opening.id;
      counts[id] = (counts[id] ?? 0) + 1;
    }
    expect(counts.a).toBeUndefined();
    expect(counts.c / 8000).toBeCloseTo(0.75, 1);
  });

  it('starts the set over when all are shown, and never repeats the one on screen', () => {
    const rows = pool(['a', 'b', 'c']);
    for (let seed = 1; seed <= 25; seed++) {
      const next = drawUnseenOpening(rows, ks('a', 'c', 'b'), seeded(seed));
      expect(next.opening.id).not.toBe('b');
      expect(next.shown).toEqual(ks('b', next.opening.id));
    }
  });

  it('returns the same opening from a pool of one', () => {
    const rows = pool(['a']);
    const first = drawUnseenOpening(rows, [], seeded(1));
    expect(first).toEqual({ ownerId: null, opening: action('a'), shown: ks('a') });
    expect(drawUnseenOpening(rows, first.shown, seeded(2))).toEqual(first);
  });

  it('ignores a shown id that left the pool', () => {
    const next = drawUnseenOpening(pool(['a', 'b']), ks('gone', 'a'), seeded(1));
    expect(next.opening.id).toBe('b');
  });

  it('returns the default for an empty pool and leaves the shown set alone', () => {
    expect(drawUnseenOpening([], ks('a'), seeded(1))).toEqual({ ownerId: null, opening: DEFAULT_OPENING, shown: ks('a') });
  });
});

describe('the pool with entities', () => {
  const guide = (over: Partial<Entity> = {}): Entity => ({
    id: 'guide', name: 'Guide', locations: ['dock'], openings: [action('g1', 'The guide waves.')], ...over,
  });
  const texts = (pool: { opening: Opening }[]) => pool.map((e) => e.opening.text);

  it('adds the rows of an entity at the starting location after the world’s own', () => {
    const pool = openingPool({
      placesOf: AS_LISTED,
      overview: overview({ openings: [action('w1', 'The world opens.')] }),
      entities: [guide()],
      startingLocationId: 'dock',
    });
    expect(texts(pool)).toEqual(['The world opens.', 'The guide waves.']);
    expect(pool.map((e) => e.ownerId)).toEqual([null, 'guide']);
  });

  it('says which entity owns the row a draw lands on', () => {
    const pool = openingPool({ placesOf: AS_LISTED, overview: overview(), entities: [guide()], startingLocationId: 'dock' });
    const drawn = drawUnseenOpening(pool, [], seeded(1));
    expect(drawn.ownerId).toBe('guide');
    expect(drawPoolEntry(pool, seeded(1)).ownerId).toBe('guide');
    expect(openingOwner(drawn.ownerId, [guide()])?.name).toBe('Guide');
    expect(openingOwner(null, [guide()])).toBeNull();
    expect(drawPoolEntry([], seeded(1))).toEqual({ ownerId: null, opening: DEFAULT_OPENING });
  });

  it('adds nothing for an entity somewhere else', () => {
    const pool = openingPool({ placesOf: AS_LISTED, overview: overview(), entities: [guide({ locations: ['market'] })], startingLocationId: 'dock' });
    expect(pool).toEqual([]);
    expect(drawOpening(pool, seeded(1))).toEqual(DEFAULT_OPENING);
  });

  it('adds nothing, with no error, for an entity written before openings', () => {
    const older: Entity = { id: 'old', name: 'Old', locations: ['dock'] };
    expect(openingPool({ placesOf: AS_LISTED, overview: overview(), entities: [older], startingLocationId: 'dock' })).toEqual([]);
  });

  it('adds nothing for an entity at no location, or with no starting location chosen', () => {
    expect(openingPool({ placesOf: AS_LISTED, overview: overview(), entities: [guide({ locations: undefined })], startingLocationId: 'dock' })).toEqual([]);
    expect(openingPool({ placesOf: AS_LISTED, overview: overview(), entities: [guide()], startingLocationId: null })).toEqual([]);
  });

  it('follows whichever of several starting locations was chosen', () => {
    const entities = [
      guide(),
      { id: 'clerk', name: 'Clerk', locations: ['market'], openings: [action('c1', 'The clerk looks up.')] },
      { id: 'both', name: 'Both', locations: ['dock', 'market'], openings: [action('b1', 'A voice calls.')] },
    ];
    const ov = overview({ openings: [action('w1', 'The world opens.')] });
    expect(texts(openingPool({ placesOf: AS_LISTED, overview: ov, entities, startingLocationId: 'dock' })))
      .toEqual(['The world opens.', 'The guide waves.', 'A voice calls.']);
    expect(texts(openingPool({ placesOf: AS_LISTED, overview: ov, entities, startingLocationId: 'market' })))
      .toEqual(['The world opens.', 'The clerk looks up.', 'A voice calls.']);
  });

  it('draws an entity’s rows by their own weights, benched and blank rows left out', () => {
    const entity = guide({
      openings: [action('g1', 'Often.'), action('g2', 'Rarely.'), action('g3', 'Benched.'), action('g4', '  ')],
      openingWeights: { g1: 3, g3: 0 },
    });
    const pool = openingPool({ placesOf: AS_LISTED, overview: overview(), entities: [entity], startingLocationId: 'dock' });
    expect(pool.map((e) => [e.opening.text, e.weight])).toEqual([['Often.', 3], ['Rarely.', 1]]);
  });

  it('keeps the world’s and the entities’ rows under a stored off flag', () => {
    const pool = openingPool({
      placesOf: AS_LISTED,
      overview: storedOff(overview({ openings: [action('w1')] })),
      entities: [guide()],
      startingLocationId: 'dock',
    });
    expect(pool).toHaveLength(2);
  });

  it('reads the entities it is handed, so a deleted entity’s rows are gone', () => {
    const ov = overview();
    expect(openingPool({ placesOf: AS_LISTED, overview: ov, entities: [guide()], startingLocationId: 'dock' })).toHaveLength(1);
    expect(openingPool({ placesOf: AS_LISTED, overview: ov, entities: [], startingLocationId: 'dock' })).toEqual([]);
  });

  it('keeps two entities that share opening ids apart, in the draw and in the shown list', () => {
    // One library entity added twice: two entity ids, the same opening ids.
    const copies = [guide({ id: 'copy-1' }), guide({ id: 'copy-2' })];
    const pool = openingPool({ placesOf: AS_LISTED, overview: overview(), entities: copies, startingLocationId: 'dock' });
    expect(pool).toHaveLength(2);
    expect(new Set(pool.map(poolKey)).size).toBe(2);
    for (let seed = 1; seed <= 25; seed++) {
      const first = drawUnseenOpening(pool, [], seeded(seed));
      const second = drawUnseenOpening(pool, first.shown, seeded(seed + 100));
      // The second draw still has an unseen row, so the list has not started over.
      expect(second.shown).toHaveLength(2);
      expect(new Set(second.shown).size).toBe(2);
    }
  });
});

describe('the pool with picked entities', () => {
  const world = overview({ openings: [action('w1', 'The world opens.')] });
  const guide: Entity = { id: 'guide', name: 'Guide', locations: ['dock'], openings: [action('g1', 'The guide waves.')] };
  const pick = (id: string, openings: Opening[], openingWeights?: Record<string, number>): Entity =>
    ({ id, name: id, openings, openingWeights });
  const texts = (pool: { opening: Opening }[]) => pool.map((e) => e.opening.text);

  it('draws only the picked entities’ rows when one of them has a drawable opening', () => {
    const pool = openingPool({
      placesOf: AS_LISTED,
      overview: world, entities: [guide], startingLocationId: 'dock',
      picked: [pick('bard', [action('b1', 'The bard tunes up.')])],
    });
    expect(texts(pool)).toEqual(['The bard tunes up.']);
    expect(pool.map((e) => e.ownerId)).toEqual(['bard']);
  });

  it('pools several picked entities’ rows together by weight', () => {
    const picked = [
      pick('bard', [action('b1', 'Bard.')], { b1: 3 }),
      pick('smith', [action('s1', 'Smith.')]),
    ];
    const pool = openingPool({ placesOf: AS_LISTED, overview: world, picked });
    expect(pool.map((e) => [e.ownerId, e.weight])).toEqual([['bard', 3], ['smith', 1]]);
    const random = seeded(11);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 20000; i++) {
      const text = drawOpening(pool, random).text;
      counts[text] = (counts[text] ?? 0) + 1;
    }
    expect(counts['Bard.'] / 20000).toBeCloseTo(0.75, 1);
    expect(counts['The world opens.']).toBeUndefined();
  });

  it('leaves the world’s pool in effect when no picked entity has a drawable opening', () => {
    const picked = [
      pick('plain', []),
      { id: 'older', name: 'Older' },
      pick('benched', [action('x1', 'Benched.')], { x1: 0 }),
      pick('blank', [action('y1', '   ')]),
    ];
    const pool = openingPool({ placesOf: AS_LISTED, overview: world, entities: [guide], startingLocationId: 'dock', picked });
    expect(texts(pool)).toEqual(['The world opens.', 'The guide waves.']);
  });

  it('draws the picked entities’ rows under a stored off flag', () => {
    const off = storedOff(overview({ openings: [action('w1')] }));
    const picked = [pick('bard', [action('b1', 'Bard.')])];
    expect(texts(openingPool({ placesOf: AS_LISTED, overview: off, entities: [guide], startingLocationId: 'dock', picked }))).toEqual(['Bard.']);
  });
});

describe('fresh opening ids', () => {
  it('re-mints every row and re-keys the weights to follow', () => {
    const next = remintOpenings({ openings: [action('a'), action('b')], openingWeights: { b: 5, gone: 2 } });
    const ids = (next.openings ?? []).map((o) => o.id);
    expect(next.openings?.map((o) => o.text)).toEqual(['Opening a.', 'Opening b.']);
    expect(ids).not.toContain('a');
    expect(new Set(ids).size).toBe(2);
    expect(next.openingWeights).toEqual({ [ids[1]]: 5 });
  });

  it('writes nothing for an owner with no rows', () => {
    expect(remintOpenings({})).toEqual({});
    expect(remintOpenings({ openings: [] })).toEqual({});
  });
});

describe('the chance each row shows', () => {
  it('agrees with the draw, blank and benched rows at 0', () => {
    const ov = overview({
      openings: [action('a'), action('b'), action('c'), action('d', ' ')],
      openingWeights: { b: 3, c: 0 },
    });
    expect(openingChances(ov)).toEqual({ a: 25, b: 75, c: 0, d: 0 });
  });

  it('reads 0 on every row when the list draws nothing', () => {
    expect(openingChances(overview({ openings: [action('a')], openingWeights: { a: 0 } }))).toEqual({ a: 0 });
  });
});

describe('what the editor writes', () => {
  it('adds an empty Opening Action at the end under a fresh id', () => {
    const ov = overview({ openings: [action('a')] });
    const next = addOpening(ov).openings!;
    expect(next).toHaveLength(2);
    expect(next[0]).toBe(ov.openings![0]);
    expect(next[1]).toMatchObject({ text: '', kind: 'action' });
    expect(next[1].id).not.toBe('a');
  });

  it('drops a removed row together with its weight', () => {
    const ov = overview({ openings: [action('a'), action('b')], openingWeights: { a: 2, b: 5 } });
    expect(removeOpening(ov, 'b')).toEqual({ openings: [action('a')], openingWeights: { a: 2 } });
    expect(removeOpening(ov, 'b').openingWeights).toEqual({ a: 2 });
    expect(removeOpening({ ...ov, openingWeights: { b: 5 } }, 'b')).toEqual({ openings: [action('a')], openingWeights: undefined });
  });

  it('stores only a weight that differs from 1', () => {
    const ov = overview({ openings: [action('a')] });
    expect(setOpeningWeight(ov, 'a', 4)).toEqual({ openingWeights: { a: 4 } });
    expect(setOpeningWeight({ ...ov, openingWeights: { a: 4 } }, 'a', 1)).toEqual({ openingWeights: undefined });
    expect(setOpeningWeight(ov, 'a', 0)).toEqual({ openingWeights: { a: 0 } });
  });

  it('sets the kind of one row and leaves the others', () => {
    const ov = overview({ openings: [action('a'), action('b')] });
    expect(setOpeningKind(ov, 'b', 'narration').openings).toEqual([action('a'), { ...action('b'), kind: 'narration' }]);
  });

  it('edits text in place and moves rows without touching weights', () => {
    const ov = overview({ openings: [action('a'), action('b'), action('c')], openingWeights: { c: 2 } });
    expect(setOpeningText(ov, 'b', 'New.').openings!.map((o) => o.text)).toEqual(['Opening a.', 'New.', 'Opening c.']);
    expect(moveOpening(ov, 2, 0)).toEqual({ openings: [action('c'), action('a'), action('b')] });
  });
});

describe('where openings are found', () => {
  it('lists every row text for chip priming and search', () => {
    const ov = overview({ openings: [action('a'), action('b')] });
    expect(openingTexts(ov)).toEqual(['Opening a.', 'Opening b.']);
    expect(openingTexts(null)).toEqual([]);
  });

  it('names each row with a find-bar key the panel recognizes', () => {
    expect(isOpeningFieldKey(openingFieldKey('a'))).toBe(true);
    expect(isOpeningFieldKey('readme')).toBe(false);
    expect(isOpeningFieldKey(undefined)).toBe(false);
  });
});

describe('the editor view', () => {
  const loc = (id: string, isStarting = false) => ({ id, name: `Place ${id}`, isStarting }) as unknown as GameLocation;
  const ent = (id: string, locations: string[] | undefined, openings: Opening[], over: Partial<Entity> = {}): Entity =>
    ({ id, name: `Entity ${id}`, locations, openings, ...over });
  const view = (over: Partial<Parameters<typeof openingsEditorView>[0]> = {}) =>
    openingsEditorView({ overview: overview(), entities: [], locations: [], connections: [], ...over });
  const chances = (v: ReturnType<typeof view>) => v.groups.map((g) => [g.entity?.id ?? null, g.rows.map((r) => r.chance)]);

  it('lists location groups in the location tree’s order, a child under its parent', () => {
    const withRequirement = (l: GameLocation) => ({ ...l, openings: [action(`${l.id}-row`)] });
    const child = { ...loc('child'), parentId: 'parent' } as GameLocation;
    const v = view({ locations: [loc('parent', true), loc('other'), child].map(withRequirement) });
    expect(v.groups.flatMap((g) => (g.location ? [g.location.id] : []))).toEqual(['parent', 'child', 'other']);
  });

  it('gives a location and an entity sharing an id and an opening id their own chances', () => {
    const dock = { ...loc('dock', true), openings: [action('x')] };
    const v = view({ locations: [dock], entities: [ent('dock', ['dock'], [action('x')], { openingWeights: { x: 3 } })] });
    expect(v.groups.map((g) => [g.location ? 'location' : g.entity ? 'entity' : 'world', g.rows.map((r) => r.chance)]))
      .toEqual([['world', []], ['location', [25]], ['entity', [75]]]);
  });

  it('lists the world’s rows first, then one group per entity with openings, in cast order', () => {
    const v = view({
      overview: overview({ openings: [action('w1')] }),
      entities: [ent('b', ['dock'], [action('b1')]), ent('none', ['dock'], []), // An entity written before openings carries no list at all.
        ent('old', ['dock'], undefined as unknown as Opening[]), ent('a', ['dock'], [action('a1')])],
      locations: [loc('dock', true)],
    });
    expect(v.groups.map((g) => [g.entity?.id ?? null, g.name])).toEqual([[null, 'W'], ['b', 'Entity b'], ['a', 'Entity a']]);
  });

  it('keeps the world group when the world has no rows of its own', () => {
    expect(view().groups).toEqual([{ entity: null, name: 'W', rows: [], showSelf: false, atNoStart: false }]);
  });

  it('gives each row its chance across every owner drawn at the starting location', () => {
    const v = view({
      overview: overview({ openings: [action('w1'), action('w2')], openingWeights: { w2: 0 } }),
      entities: [ent('g', ['dock'], [action('g1'), action('g2')], { openingWeights: { g2: 2 } })],
      locations: [loc('dock', true)],
    });
    expect(chances(v)).toEqual([[null, [25, 0]], ['g', [25, 50]]]);
    expect(v.groups[1].rows.map((r) => r.weight)).toEqual([1, 2]);
  });

  it('reads 0 for a blank or benched row', () => {
    const v = view({
      overview: overview({ openings: [action('w1'), action('blank', ''), action('bench')], openingWeights: { bench: 0 } }),
      entities: [ent('near', ['dock'], [action('n1', '')])],
      locations: [loc('dock', true), loc('cave')],
    });
    expect(chances(v)).toEqual([[null, [100, 0, 0]], ['near', [0]]]);
  });

  const selfRow = (id: string): Opening => ({ ...action(id), self: true });

  describe('with a Custom Persona entity', () => {
    const custom = (locations: string[] | undefined = ['dock']) =>
      ent('c', locations, [action('c1'), selfRow('cs1'), selfRow('cs2')], { customPersona: true, openingWeights: { cs2: 3 } });
    const marks = (v: ReturnType<typeof view>) => v.groups.map((g) => g.rows.map((r) => r.neverDraws));

    it('marks its Others rows and drops their chance, and its Self rows keep theirs', () => {
      const v = view({ overview: overview({ openings: [action('w1')] }), entities: [custom()], locations: [loc('dock', true)] });
      expect(chances(v)).toEqual([[null, [100]], ['c', [null, 25, 75]]]);
      expect(marks(v)).toEqual([[false], [true, false, false]]);
    });

    it('gives the world the default opening when only those rows have text, as the draw does', () => {
      const v = view({ entities: [custom()], locations: [loc('dock', true)] });
      expect(v.defaultOpening).toBe(true);
      expect(v.defaultStarts.map((l) => l.id)).toEqual(['dock']);
    });

    it('marks nothing on an ordinary entity or a persona', () => {
      const v = view({
        entities: [ent('g', ['dock'], [action('g1')]), ent('p', ['dock'], [action('p1'), selfRow('p2')], { persona: true })],
        locations: [loc('dock', true)],
      });
      expect(marks(v)).toEqual([[], [false], [false, false]]);
    });

    it('never gets the No Starting Location badge, with or without a location', () => {
      for (const locations of [['dock'], [], undefined]) {
        const v = view({ entities: [custom(locations)], locations: [loc('dock', true)] });
        expect(v.groups.map((g) => g.atNoStart)).toEqual([false, false]);
      }
    });

    it('shows its Others rows with the mark with several starts and at a lone start', () => {
      const several = [loc('dock', true), loc('cave', true)];
      expect(marks(view({ entities: [custom()], locations: several }))).toEqual([[], [true, false, false]]);
      expect(marks(view({ entities: [custom()], locations: [loc('dock', true)] }))).toEqual([[], [true, false, false]]);
    });

    it('gives the entity’s own list a dash and the mark on those rows', () => {
      expect(ownerOpeningRows(custom()).map((r) => [r.opening.id, r.chance, r.neverDraws])).toEqual([
        ['c1', null, true], ['cs1', 25, false], ['cs2', 75, false],
      ]);
      expect(ownerOpeningRows(ent('g', ['dock'], [action('g1')])).map((r) => [r.chance, r.neverDraws])).toEqual([[100, false]]);
    });
  });

  describe('the number in an unnamed row’s label', () => {
    const owner = (): Entity => ent('g', ['dock'], [selfRow('s1'), action('a1'), action('a2')]);

    it('counts the hidden Self row ahead, and keeps the number when the shown set changes', () => {
      expect(ownerOpeningRows(owner(), false).map((r) => [r.opening.id, r.index])).toEqual([['a1', 1], ['a2', 2]]);
      expect(ownerOpeningRows(owner(), true).map((r) => [r.opening.id, r.index])).toEqual([['s1', 0], ['a1', 1], ['a2', 2]]);
    });
  });

  describe('with a Persona-Only entity', () => {
    const only = (locations: string[] | undefined = ['dock']) =>
      ent('o', locations, [action('o1'), selfRow('os1'), selfRow('os2')], { persona: true, personaOnly: true, openingWeights: { os2: 3 } });
    const marks = (v: ReturnType<typeof view>) => v.groups.map((g) => g.rows.map((r) => r.neverDraws));

    it('marks its Others rows and drops their chance, and its Self rows keep theirs', () => {
      const v = view({ overview: overview({ openings: [action('w1')] }), entities: [only()], locations: [loc('dock', true)] });
      expect(chances(v)).toEqual([[null, [100]], ['o', [null, 25, 75]]]);
      expect(marks(v)).toEqual([[false], [true, false, false]]);
    });

    it('takes those rows out of the pool, so they dilute no other row', () => {
      const v = view({
        overview: overview({ openings: [action('w1')] }),
        entities: [only(), ent('g', ['dock'], [action('g1')])],
        locations: [loc('dock', true)],
      });
      expect(chances(v)).toEqual([[null, [50]], ['o', [null, 25, 75]], ['g', [50]]]);
    });

    it('gives the world the default opening when only those rows have text, as the draw does', () => {
      const v = view({ entities: [only()], locations: [loc('dock', true)] });
      expect(v.defaultOpening).toBe(true);
      expect(v.defaultStarts.map((l) => l.id)).toEqual(['dock']);
    });

    it('never gets the No Starting Location badge, with or without a location', () => {
      for (const locations of [['dock'], [], undefined]) {
        const v = view({ entities: [only(locations)], locations: [loc('dock', true)] });
        expect(v.groups.map((g) => g.atNoStart)).toEqual([false, false]);
      }
    });

    it('shows its Others rows with the mark with several starts and at a lone start', () => {
      const several = [loc('dock', true), loc('cave', true)];
      expect(marks(view({ entities: [only()], locations: several }))).toEqual([[], [true, false, false]]);
      expect(marks(view({ entities: [only()], locations: [loc('dock', true)] }))).toEqual([[], [true, false, false]]);
    });

    it('gives the entity’s own list a dash and the mark on those rows', () => {
      expect(ownerOpeningRows(only()).map((r) => [r.opening.id, r.chance, r.neverDraws])).toEqual([
        ['o1', null, true], ['os1', 25, false], ['os2', 75, false],
      ]);
    });

    it('leaves Playable and Cast rows in the pool, each with its chance and no mark', () => {
      const v = view({
        entities: [ent('p', ['dock'], [action('p1')], { persona: true }), ent('g', ['dock'], [action('g1')])],
        locations: [loc('dock', true)],
      });
      expect(chances(v)).toEqual([[null, []], ['p', [50]], ['g', [50]]]);
      expect(marks(v)).toEqual([[], [false], [false]]);
    });

    it('reads the Persona-Only flag only with the Persona mark, as the cast does', () => {
      const unmarked = ent('u', ['dock'], [action('u1')], { personaOnly: true });
      const v = view({ entities: [unmarked], locations: [loc('dock', true)] });
      expect(chances(v)).toEqual([[null, []], ['u', [100]]]);
      expect(marks(v)).toEqual([[], [false]]);
    });

    it.each<[string, Partial<Entity>, boolean]>([
      ['Cast', {}, false],
      ['Playable', { persona: true }, false],
      ['Persona-Only', { persona: true, personaOnly: true }, true],
      ['Custom Persona', { customPersona: true }, true],
      ['the Persona-Only flag alone', { personaOnly: true }, false],
    ])('answers whether Others rows can draw on %s', (_name, role, never) => {
      expect(othersNeverDraw(ent('e', ['dock'], [], role))).toBe(never);
    });
  });

  describe('with several starts', () => {
    const self = (id: string): Opening => ({ ...action(id), self: true });
    const sources = {
      overview: overview({ openings: [action('w1')] }),
      entities: [
        ent('d', ['dock'], [action('d1')]),
        ent('m', ['market'], [action('m1')]),
        ent('p', ['market'], [action('p1'), self('ps1'), self('ps2')], { persona: true, openingWeights: { ps2: 3 } }),
      ],
      locations: [
        { ...loc('dock', true), openings: [action('dock1')] },
        { ...loc('market', true), openings: [action('market1')] },
        { ...loc('cave'), openings: [action('cave1')] },
      ],
    };
    const owners = (v: ReturnType<typeof view>) => v.groups.map((g) => g.location?.id ?? g.entity?.id ?? null);

    it('list every group, with chances on Self rows only', () => {
      const v = view(sources);
      expect(v.allLocations).toBe(true);
      expect(v.startId).toBeNull();
      expect(v.starts.map((s) => s.id)).toEqual(['dock', 'market']);
      expect(owners(v)).toEqual([null, 'dock', 'market', 'cave', 'd', 'm', 'p']);
      expect(v.groups.map((g) => g.atNoStart)).toEqual([false, false, false, true, false, false, false]);
      expect(chances(v)).toEqual([[null, [null]], [null, [null]], [null, [null]], [null, [null]],
        ['d', [null]], ['m', [null]], ['p', [null, 25, 75]]]);
    });

    it('treat every location as a start when none is flagged, as the start of play does', () => {
      const v = view({ entities: [ent('m', ['market'], [action('m1')])], locations: [loc('dock'), loc('market')] });
      expect(v.starts.map((s) => s.id)).toEqual(['dock', 'market']);
      expect(v.allLocations).toBe(true);
      expect(v.groups[1].atNoStart).toBe(false);
    });
  });

  it('describes a lone start with percentages and marks what it never reaches', () => {
    const sources = {
      overview: overview({ openings: [action('w1')] }),
      entities: [ent('d', ['dock'], [action('d1')]), ent('far', ['cave'], [action('f1')])],
      locations: [loc('dock', true), { ...loc('cave'), openings: [action('cave1')] }],
    };
    const v = view(sources);
    expect(v.allLocations).toBe(false);
    expect(v.startId).toBe('dock');
    expect(chances(v)).toEqual([[null, [50]], [null, [null]], ['d', [50]], ['far', [null]]]);
    expect(v.groups.map((g) => g.atNoStart)).toEqual([false, true, false, true]);
  });

  describe('at each row’s start hour', () => {
    const at = (id: string, place: string, over: Partial<EntityStart> = {}): EntityStart => ({ id, place, weight: 1, schedule: [], ...over });
    const night = { start: 20 * 60, end: 4 * 60 };
    const atNight = (does: ScheduleAction) => [{ id: 'r', time: night, action: does }];
    const stay = (place: string): ScheduleAction => ({ kind: 'stay', place });
    const wander = (...places: [string, number][]): ScheduleAction =>
      ({ kind: 'wander', idle: 30, places: places.map(([place, weight]) => ({ place, weight })) });
    const locations = [loc('harbor', true), loc('loft'), loc('attic')];
    const link = (id: string, a: string, b: string): Connection => ({ id, a, b, aToB: {}, bToA: {} });
    const connections = [link('c1', 'loft', 'harbor'), link('c2', 'loft', 'attic')];
    const timed = (id: string, time?: Daypart): Opening => ({ ...action(id), ...(time && { time }) });
    const patron = (openings: Opening[], routines = oneRoutine([at('s', 'loft', { schedule: atNight(stay('harbor')) })], []), over: Partial<Entity> = {}) =>
      ent('patron', undefined, openings, { kind: 'unique', routines, ...over });
    const run = (entity: Entity, defaultTime?: Daypart, places = locations) => view({
      overview: overview({ openings: [action('w1')], defaultTime }), entities: [entity], locations: places, connections,
    });
    /** The entity group's badge and chances. */
    const read = (v: ReturnType<typeof view>) => {
      const group = v.groups.find((g) => g.entity)!;
      return [group.atNoStart, group.rows.map((r) => r.chance)];
    };

    it('shows no badge for a patron with a Night Opening, and one with only a Morning Opening', () => {
      expect(read(run(patron([timed('p', 'night')])))).toEqual([false, [50]]);
      const morning = run(patron([timed('p', 'morning')]));
      expect(read(morning)).toEqual([true, [null]]);
      expect(morning.groups[0].rows.map((r) => r.chance)).toEqual([100]);
    });

    it('drops only the row that cannot pass', () => {
      expect(read(run(patron([timed('p1', 'night'), timed('p2', 'morning')])))).toEqual([false, [50, null]]);
    });

    it('reads a row with no Time at the Default Time, else at 8 AM', () => {
      expect(read(run(patron([timed('p')])))).toEqual([true, [null]]);
      expect(read(run(patron([timed('p')]), 'night'))).toEqual([false, [50]]);
    });

    it('counts every Routine, whatever its gate', () => {
      const routines = [
        ...oneRoutine([at('s', 'loft')], []),
        { id: 'routine-2', name: 'Late', requires: [{ all: [{ kind: 'trait' as const, id: 'never' }] }], starts: [at('t', 'harbor')] },
      ];
      expect(read(run(patron([timed('p')], routines)))).toEqual([false, [50]]);
    });

    it('skips a weight-0 Start beside a weighted one, and counts it when none has weight', () => {
      const unrolled = oneRoutine([at('s', 'loft'), at('t', 'harbor', { weight: 0 })], []);
      expect(read(run(patron([timed('p')], unrolled)))).toEqual([true, [null]]);
      const unweighted = oneRoutine([at('s', 'loft', { weight: 0 }), at('t', 'harbor', { weight: 0 })], []);
      expect(read(run(patron([timed('p')], unweighted)))).toEqual([false, [50]]);
      expect(read(run(patron([timed('p')], unrolled, { kind: 'generic' })))).toEqual([false, [50]]);
    });

    it('counts a wanderer for its Start’s place alone when the list holds it, else for each place it can pick', () => {
      const wandering = (start: string, ...places: [string, number][]) =>
        run(patron([timed('p', 'night')], oneRoutine([at('s', start, { schedule: atNight(wander(...places)) })], [])));
      expect(read(wandering('loft', ['loft', 1], ['harbor', 1]))).toEqual([true, [null]]);
      expect(read(wandering('loft', ['attic', 5], ['harbor', 1]))).toEqual([false, [50]]);
      expect(read(wandering('loft', ['attic', 1], ['harbor', 0]))).toEqual([true, [null]]);
    });

    it('counts a patrol for its first stop, and an Away row for no place', () => {
      const patrol = (...stops: string[]) => run(patron([timed('p', 'night')], oneRoutine([at('s', 'loft', {
        schedule: atNight({ kind: 'patrol', stops: stops.map((place) => ({ place, idle: 30 })) }),
      })], [])));
      expect(read(patrol('harbor', 'attic'))).toEqual([false, [50]]);
      expect(read(patrol('attic', 'harbor'))).toEqual([true, [null]]);
      const away = oneRoutine([at('s', 'harbor', { schedule: atNight({ kind: 'away' }) })], []);
      expect(read(run(patron([timed('p', 'night')], away)))).toEqual([true, [null]]);
    });

    it('counts a follower at the start, whatever its schedule says', () => {
      const follower = oneRoutine([at('s', PLAYER_START, { beginsFollowing: true, schedule: atNight({ kind: 'away' }) })], []);
      expect(read(run(patron([timed('p', 'night')], follower)))).toEqual([false, [50]]);
    });

    it('judges every start when there are several, and names those left with the default opening', () => {
      const starts = [loc('harbor', true), loc('attic', true), loc('loft')];
      const entity = patron([timed('p', 'night')]);
      const bare = (openings: Opening[]) => view({ entities: [patron(openings)], locations: starts, connections });
      expect(read(run(entity, undefined, starts))).toEqual([false, [null]]);
      // The patron reaches the harbor at night and never the attic.
      expect(bare([timed('p', 'night')]).defaultStarts.map((l) => l.id)).toEqual(['attic']);
      expect(bare([timed('p', 'morning')]).defaultStarts.map((l) => l.id)).toEqual(['harbor', 'attic']);
      expect(bare([timed('p', 'morning')]).groups[1].atNoStart).toBe(true);
    });
  });

  describe('an entity with a kind is at a start only where it can begin', () => {
    const start = (id: string, place: string, rowPlace?: string) => ({
      id, place, weight: 1,
      schedule: rowPlace ? [{ id: `${id}-r`, time: 'allDay' as const, action: { kind: 'stay' as const, place: rowPlace } }] : [],
    });
    // Its stored list holds the row place, as the derived list does.
    const visitor = ent('visitor', ['cave', 'dock'], [action('v1')], { kind: 'unique', routines: oneRoutine([start('v', 'cave', 'dock')], []) });
    const urchin = ent('urchin', undefined, [action('u1')], { kind: 'unique', routines: oneRoutine([start('u', PLAYER_START)], []) });
    const v = view({ overview: overview({ openings: [action('w1')] }), entities: [visitor, urchin], locations: [loc('dock', true), loc('cave')] });

    it('leaves out a Unique entity whose only tie to the start is a Schedule row', () => {
      expect(v.groups[1]).toMatchObject({ entity: visitor, atNoStart: true });
      expect(v.groups[1].rows.map((r) => r.chance)).toEqual([null]);
    });

    it('counts an entity that begins at Player\'s Starting Location at the start, with its chance', () => {
      expect(v.groups[2]).toMatchObject({ entity: urchin, atNoStart: false });
      expect(chances(v)).toEqual([[null, [50]], ['visitor', [null]], ['urchin', [50]]]);
    });
  });

  it('filters nothing in a world with no locations, marking the entities no start reaches', () => {
    const v = view({
      overview: overview({ openings: [action('w1')] }),
      entities: [ent('g', ['x'], [action('g1')]), ent('nowhere', undefined, [action('n1')])],
    });
    expect(v.starts).toEqual([]);
    expect(v.allLocations).toBe(false);
    expect(v.startId).toBeNull();
    expect(chances(v)).toEqual([[null, [100]], ['g', [null]], ['nowhere', [null]]]);
    expect(v.groups.map((g) => g.atNoStart)).toEqual([false, true, true]);
  });

  describe('the default opening', () => {
    const locations = [loc('dock', true), loc('market', true), loc('cave', true)];
    const entities = [ent('d', ['dock'], [action('d1')]), ent('m', ['market'], [action('m1', '')])];
    const defaults = (v: ReturnType<typeof view>) => [v.defaultOpening, v.defaultStarts.map((l) => l.id)];

    it('names every start whose pool is empty', () => {
      expect(defaults(view({ entities, locations }))).toEqual([true, ['market', 'cave']]);
    });

    it('shows nowhere when every start draws something, benched rows aside', () => {
      const v = view({ overview: overview({ openings: [action('w1'), action('w2')], openingWeights: { w2: 0 } }), entities, locations });
      expect(defaults(v)).toEqual([false, []]);
      const benched = view({ overview: overview({ openings: [action('w1')], openingWeights: { w1: 0 } }), locations });
      expect(defaults(benched)).toEqual([true, ['dock', 'market', 'cave']]);
    });

    it('ignores every Self row, which no start pool holds', () => {
      const persona = ent('p', ['cave'], [{ ...action('ps1'), self: true }], { persona: true });
      const v = view({ overview: overview(), entities: [...entities, persona], locations });
      expect(defaults(v)).toEqual([true, ['market', 'cave']]);
    });

    it('shows, unnamed, in a world with no locations whose own rows are empty', () => {
      expect(defaults(view({ entities }))).toEqual([true, []]);
      expect(defaults(view({ overview: overview({ openings: [action('w1')] }) }))).toEqual([false, []]);
    });
  });
});
