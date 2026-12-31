import { describe, expect, it } from 'vitest';
import { keepFollowerRows, movePlayer, type MoveReads } from './playerMove';
import { currentBook } from './followerBook';
import { castCourses, ungatedPick } from './entityKind';
import { positionWorld } from './positionPlay';
import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState } from './playthroughState';
import { namesAsStored } from './turnParticipants';
import { oneRoutine } from '@/test/routines';
import type { Connection, Entity, EntityStart, GameLocation, SceneEntity } from '@/types';

const PIER: GameLocation = { id: 'pier', name: 'The Long Pier' };
const HALL: GameLocation = { id: 'hall', name: 'Guild Hall' };
const ROAD: Connection = { id: 'road', a: PIER.id, b: HALL.id, aToB: {}, bToA: {} };
const night: EntityStart['schedule'][number] = { id: 'night', time: { start: 1200, end: 360 }, strict: true, action: { kind: 'stay', place: HALL.id } };
/** Spends the night in the hall and the rest of the day on the pier. */
const bram = { id: 'bram', name: 'Bram', kind: 'unique', routines: oneRoutine([{ id: 'pier', place: PIER.id, weight: 1, schedule: [night] }], 'anywhere') } as Entity;
const oriel = { id: 'oriel', name: 'Oriel', kind: 'unique' } as Entity;
const courses = castCourses([bram], [], ungatedPick);

const reads: MoveReads = {
  positionWorld: (now, at) => positionWorld(courses, now, at, [PIER, HALL], [ROAD], () => 0),
  allEntities: () => [bram, oriel],
  participants: () => namesAsStored,
};
const row = (name: string): SceneEntity => ({ name, revealed: true });

const storeAt = (over: Partial<PlaythroughState>) => createPlaythroughStore({
  ...emptyPlaythrough(), currentLocation: PIER,
  entityPositions: { bram: PIER.id }, uniqueStates: { bram: { startId: 'pier', lastRun: 600 } }, ...over,
});

describe('movePlayer', () => {
  it('moves the player and places the cast for the story clock the store holds', () => {
    // Hour 13 is 21:00, night, so Bram is in the hall; hour 11 is 19:00, so he is still on the pier.
    const late = storeAt({ gameTime: 13 });
    movePlayer(late, () => reads, HALL);
    expect(late.get('currentLocation')).toBe(HALL);
    expect(currentBook(late).positions.bram).toBe(HALL.id);
    const early = storeAt({ gameTime: 11 });
    movePlayer(early, () => reads, HALL);
    expect(currentBook(early).positions.bram).toBe(PIER.id);
  });

  it('keeps only the followers\' scene rows, unless the caller adds followers first', () => {
    const following = { oriel: { startId: 'pier', lastRun: 600, follow: { mode: 'following' as const } } };
    const moved = storeAt({ gameTime: 11, visibleEntities: [row('Bram'), row('Oriel')] });
    moved.set('uniqueStates', (uniques) => ({ ...uniques, ...following }));
    movePlayer(moved, () => reads, HALL);
    expect(moved.get('visibleEntities').map((r) => r.name)).toEqual(['Oriel']);
    const later = storeAt({ gameTime: 11, visibleEntities: [row('Bram'), row('Oriel')] });
    movePlayer(later, () => reads, HALL, false);
    expect(later.get('visibleEntities').map((r) => r.name)).toEqual(['Bram', 'Oriel']);
    later.set('uniqueStates', (uniques) => ({ ...uniques, ...following }));
    keepFollowerRows(later, () => reads);
    expect(later.get('visibleEntities').map((r) => r.name)).toEqual(['Oriel']);
  });
});
