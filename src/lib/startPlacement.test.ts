import { describe, expect, it } from 'vitest';
import { canStartAt } from '@/lib/entityPlaces';
import { ungatedPick } from '@/lib/entityKind';
import { PLAYER_START } from '@/lib/playerStart';
import { startPlacement, type StartPlacementInput } from '@/lib/startPlacement';
import { oneRoutine } from '@/test/routines';
import type { Entity, EntityStart, GameLocation, ScheduleRow } from '@/types';

const locations: GameLocation[] = ['harbor', 'loft', 'dock', 'yard'].map((id) => ({ id, name: id }));
const connections = ['loft', 'dock', 'yard'].map((to) => ({ id: to, a: 'harbor', b: to, aToB: {}, bToA: {} }));
const at = (place: string, weight = 1, over: Partial<EntityStart> = {}): EntityStart => ({ id: `at-${place}`, place, weight, schedule: [] , ...over });
const roamer: Entity = { id: 'roamer', name: 'Roamer', kind: 'unique', routines: oneRoutine([at('loft', 1), at('dock', 2), at('yard', 7)]) };

const bookOf = (seed: string, entities: Entity[], over: Partial<StartPlacementInput> = {}) => startPlacement({
  seed, entities, locations, connections, personaRef: { source: 'none' }, offLocationIds: new Set(), pick: ungatedPick,
  now: 480, playerStart: 'harbor', playerAt: 'harbor', ...over,
});
const seeds = Array.from({ length: 4000 }, (_, i) => `seed-${i}`);

describe("a Unique entity's Start at the start of a game", () => {
  it('wins as often as its weight says', () => {
    const wins: Record<string, number> = {};
    for (const seed of seeds) {
      const place = bookOf(seed, [roamer]).positions.roamer;
      wins[place] = (wins[place] ?? 0) + 1;
    }
    for (const [place, share] of [['loft', 0.1], ['dock', 0.2], ['yard', 0.7]] as const) {
      expect(Math.abs(wins[place] / seeds.length - share)).toBeLessThan(0.02);
    }
  });

  it('is drawn for each Routine apart', () => {
    const two: Entity = {
      ...roamer,
      routines: ['first', 'second'].map((id) => ({ id, name: id, starts: [at('loft'), at('dock')] })),
    };
    const differs = seeds.slice(0, 200).some((seed) => {
      const { startId, rolls } = bookOf(seed, [two]).uniques.roamer;
      return rolls?.second !== startId;
    });
    expect(differs).toBe(true);
  });

  it('gives its place to the next best one while its location is off, and takes it back', () => {
    const winners = seeds.slice(0, 200).map((seed) => {
      const open = bookOf(seed, [roamer]).positions.roamer;
      const shut = bookOf(seed, [roamer], { offLocationIds: new Set([open]) }).positions.roamer;
      expect(shut).not.toBe(open);
      // A location that was not the winner changes nothing when it is off.
      const other = ['loft', 'dock', 'yard'].find((id) => id !== open && id !== shut)!;
      expect(bookOf(seed, [roamer], { offLocationIds: new Set([other]) }).positions.roamer).toBe(open);
      expect(bookOf(seed, [roamer]).positions.roamer).toBe(open);
      return open;
    });
    expect(new Set(winners).size).toBe(3);
  });

  it('takes nobody at the player’s start while that location is off, a follower apart', () => {
    const away = { offLocationIds: new Set(['harbor']), playerAt: 'loft' };
    const sailor: Entity = { id: 'sailor', name: 'Sailor', kind: 'unique', routines: oneRoutine([at(PLAYER_START, 9), at('dock')]) };
    const crew: Entity = { id: 'crew', name: 'Crew', kind: 'generic', routines: oneRoutine([at(PLAYER_START), at('dock')]) };
    const hound: Entity = {
      id: 'hound', name: 'Hound', kind: 'unique', routines: oneRoutine([at(PLAYER_START, 1, { beginsFollowing: true })]),
    };
    for (const seed of seeds.slice(0, 20)) {
      const book = bookOf(seed, [sailor, crew, hound], away);
      expect(book.positions).toEqual({ sailor: 'dock', hound: 'loft' });
      expect(Object.values(book.generics.crew).map((g) => g.position)).toEqual(['dock']);
    }
  });

  it('keeps the player’s location on', () => {
    const home: Entity = { id: 'home', name: 'Home', kind: 'unique', routines: oneRoutine([at('harbor')]) };
    expect(bookOf('s', [home], { offLocationIds: new Set(['harbor']) }).positions.home).toBe('harbor');
    expect(bookOf('s', [home], { offLocationIds: new Set(['harbor']), playerAt: 'loft' }).positions.home).toBeUndefined();
  });
});

describe('a Wander row at the start of a game', () => {
  const round: ScheduleRow = {
    id: 'round', time: 'allDay', action: { kind: 'wander', idle: 60, places: ['loft', 'dock', 'yard'].map((place) => ({ place, weight: 1 })) },
  };
  const gulls: Entity = {
    id: 'gull', name: 'Gull', kind: 'generic',
    routines: oneRoutine([1, 2, 3, 4, 5, 6].map((n) => at('harbor', 1, { id: `gull-${n}`, schedule: [round] }))),
  };
  const placesIn = (seed: string, now = 480) => Object.values(bookOf(seed, [gulls], { now }).generics.gull).map((g) => g.position);

  it('keeps a body whose Start the row lists', () => {
    const loafer: Entity = { id: 'loafer', name: 'Loafer', kind: 'unique', routines: oneRoutine([at('loft', 1, { schedule: [round] })]) };
    expect(new Set(seeds.slice(0, 50).map((seed) => bookOf(seed, [loafer]).positions.loafer))).toEqual(new Set(['loft']));
  });

  it('spreads a Generic crowd, and gives one seed the same places each time', () => {
    const places = placesIn('seed-1');
    expect(new Set(places).size).toBeGreaterThan(1);
    expect(placesIn('seed-1')).toEqual(places);
  });

  it('draws by the seed and by the hour', () => {
    expect(new Set(seeds.slice(0, 50).map((seed) => placesIn(seed).join())).size).toBeGreaterThan(1);
    expect(seeds.slice(0, 50).some((seed) => placesIn(seed, 480).join() !== placesIn(seed, 1200).join())).toBe(true);
  });
});

describe('the hourly start places the Openings tab reads', () => {
  const night = (action: ScheduleRow['action']): ScheduleRow[] => [{ id: 'r', time: { start: 1200, end: 240 }, action }];
  const places = (...ids: string[]) => ids.map((place) => ({ place, weight: 1 }));
  const rows: [string, ScheduleRow[], Partial<EntityStart>?][] = [
    ['a Stay', night({ kind: 'stay', place: 'harbor' })],
    ['a Wander that lists the Start', night({ kind: 'wander', idle: 30, places: places('loft', 'harbor') })],
    ['a Wander that does not', night({ kind: 'wander', idle: 30, places: places('dock', 'harbor') })],
    ['a Patrol from the harbor', night({ kind: 'patrol', stops: ['harbor', 'dock'].map((place) => ({ place, idle: 30 })) })],
    ['a Patrol to the harbor', night({ kind: 'patrol', stops: ['dock', 'harbor'].map((place) => ({ place, idle: 30 })) })],
    ['an Away', night({ kind: 'away' })],
    ['a follower who is Away', night({ kind: 'away' }), { place: PLAYER_START, beginsFollowing: true }],
  ];

  it.each((['unique', 'generic'] as const).flatMap((kind) => rows.map(([name, schedule, over]) => ({ kind, name, schedule, over }))))(
    'agrees with the game for a $kind entity on $name', ({ kind, schedule, over }) => {
      const entity: Entity = { id: 'e', name: 'E', kind, routines: oneRoutine([at('loft', 1, { schedule, ...over })]) };
      const inGame = seeds.slice(0, 100).some((seed) => {
        const book = bookOf(seed, [entity], { now: 1200 });
        return [book.positions.e, ...Object.values(book.generics.e ?? {}).map((g) => g.position)].includes('harbor');
      });
      expect(canStartAt(entity, { locations, connections }, 'harbor', 1200)).toBe(inGame);
    },
  );
});
