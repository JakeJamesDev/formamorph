import { describe, expect, it } from 'vitest';
import type { Connection, Entity, EntityStart, GameLocation, ScheduleAction, ScheduleRow } from '@/types';
import { castCourses } from '@/lib/entityKind';
import { EMPTY_BOOK, pullUnique, startFollowing, startWaiting, type PositionBook } from '@/lib/positionEngine';
import { placeAll, positionWorld } from '@/lib/positionPlay';
import { oneRoutine } from '@/test/routines';
import { NOON, start } from '@/test/entityKindFixture';

/** A hidden entity's Routine: it runs on while the player stays, and the Hide ends once it leaves. */

const LOCATIONS: GameLocation[] = [{ id: 'hall', name: 'Hall', isStarting: true }, { id: 'yard', name: 'Yard' }];
const CONNECTIONS: Connection[] = [{ id: 'door', a: 'hall', b: 'yard', aToB: {}, bToA: {} }];
const HOUR = 60;
const LATER = NOON + 90; // 13:30

const row = (action: ScheduleAction, time: ScheduleRow['time'] = 'allDay'): ScheduleRow =>
  ({ id: time === 'allDay' ? 'all' : 'timed', time, action });
const stay = (place: string): ScheduleAction => ({ kind: 'stay', place });
const wander: ScheduleAction = { kind: 'wander', places: [{ place: 'hall', weight: 1 }, { place: 'yard', weight: 1 }], idle: HOUR };
const patrol: ScheduleAction = { kind: 'patrol', stops: [{ place: 'hall', idle: HOUR }, { place: 'yard', idle: HOUR }] };
const toYard: ScheduleAction = { kind: 'wander', places: [{ place: 'yard', weight: 1 }], idle: HOUR };
const afternoon = { start: 13 * HOUR, end: 15 * HOUR };
/** At the hall until 13:00, then `then`. */
const leavesAtOne = (then: ScheduleAction = stay('yard')) => [row(stay('hall')), row(then, afternoon)];

const keeper = (schedule: ScheduleRow[], at: EntityStart = start('hall', schedule)): Entity =>
  ({ id: 'keeper', name: 'Keeper', kind: 'unique', routines: oneRoutine([at], ['hall']) });

/** Each schedule is one copy of the Generic entity, starting at the hall unless it names another place. */
const crows = (...copies: { schedule: ScheduleRow[]; place?: string }[]): Entity => ({
  id: 'crows', name: 'Crows', kind: 'generic',
  routines: oneRoutine(copies.map(({ schedule, place = 'hall' }, i) => ({ id: `copy-${i}`, place, weight: 1, schedule }))),
});

const world = (entity: Entity, now: number) => positionWorld(castCourses([entity]), now, 'hall', LOCATIONS, CONNECTIONS, () => 0);
const placed = (entity: Entity) => placeAll(EMPTY_BOOK, world(entity, NOON));
const stepped = (entity: Entity, now = LATER, book: PositionBook = placed(entity), hidden = true) =>
  placeAll({ ...book, hides: hidden ? { [entity.id]: 'hall' } : {} }, world(entity, now));

describe('a hidden entity keeps to its Routine', () => {
  it.each([
    ['on Wander', [row(wander)], 'yard'],
    ['on Patrol', [row(patrol)], 'yard'],
    ['on a timed Stay row', leavesAtOne(), 'yard'],
    ['on a row that turns Away', leavesAtOne({ kind: 'away' }), undefined],
  ] as const)('leaves when its move is due %s, which ends the Hide', (_name, schedule, to) => {
    const entity = keeper([...schedule]);
    expect(stepped(entity, LATER, placed(entity), false).positions.keeper).toBe('hall');
    const after = stepped(entity);
    expect(after.positions.keeper).toBe(to);
    expect(after.hides).toEqual({});
  });

  it('stays hidden on an all-day Stay row over several days', () => {
    const after = stepped(keeper([row(stay('hall'))]), NOON + 3 * 24 * HOUR);
    expect(after.positions.keeper).toBe('hall');
    expect(after.hides).toEqual({ keeper: 'hall' });
  });

  it('is visible when it leaves and returns within one step', () => {
    const after = stepped(keeper([row(patrol)]), NOON + 2 * HOUR + 30);
    expect(after.positions.keeper).toBe('hall');
    expect(after.hides).toEqual({});
  });

  it.each([
    ['not while it waits', NOON + 30, 'hall'],
    ['once its wait ends', NOON + HOUR + 1, 'yard'],
  ] as const)('leaves a place it was told to wait at %s', (_name, now, expected) => {
    const entity = keeper([], start('yard', [row(stay('yard'))]));
    const { uniques, scene } = world(entity, NOON);
    const followed = startFollowing(placed(entity), uniques.get('keeper')!, scene, { script: true });
    const waiting = startWaiting({ ...followed, positions: { keeper: 'hall' } }, 'keeper', 'hour', NOON);
    const after = stepped(entity, now, waiting);
    expect(after.positions.keeper).toBe(expected);
    expect(after.hides).toEqual(expected === 'hall' ? { keeper: 'hall' } : {});
  });

  it.each([
    ['at once on a Stay row', stay('yard'), NOON + 1, 'yard'],
    ['not while its hold lasts on Wander', toYard, NOON + 30, 'hall'],
    ['once its hold ends on Wander', toYard, NOON + HOUR + 1, 'yard'],
  ] as const)('goes back to its Schedule after a narration pull, %s', (_name, action, now, expected) => {
    const entity = keeper([], start('yard', [row(action)]));
    const { uniques, scene } = world(entity, NOON);
    const pulled = pullUnique(placed(entity), uniques.get('keeper')!, 'hall', scene);
    expect(pulled.positions.keeper).toBe('hall');
    const after = stepped(entity, now, pulled);
    expect(after.positions.keeper).toBe(expected);
    expect(after.hides).toEqual(expected === 'hall' ? { keeper: 'hall' } : {});
  });
});

describe('a hidden Generic entity on its Routine', () => {
  const stays = { schedule: [row(stay('hall'))] };
  const leaves = { schedule: leavesAtOne() };
  const returns = { schedule: [row(patrol)] };
  const walksIn = { place: 'yard', schedule: [row(stay('yard')), row(stay('hall'), afternoon)] };

  it.each([
    ['one of two copies leaves', [stays, leaves], LATER, true],
    ['both copies leave', [leaves, leaves], LATER, false],
    ['one copy walks in as another leaves', [leaves, walksIn], LATER, true],
    ['its only copy leaves and returns', [returns], NOON + 2 * HOUR + 30, false],
    ['one copy returns while another stayed', [returns, stays], NOON + 2 * HOUR + 30, true],
  ] as const)('keeps the Hide only while a body stands there that did not leave: %s', (_name, copies, now, hidden) => {
    expect(stepped(crows(...copies), now).hides).toEqual(hidden ? { crows: 'hall' } : {});
  });
});
