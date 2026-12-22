// The cast's places at a game's start and on a page-one regenerate. Every roll comes from the Playthrough Seed.
import { hashUnit } from '@/lib/contentHash';
import { castCourses, withoutRoutinePlace, type RoutinePick } from '@/lib/entityKind';
import { positionedCast } from '@/lib/entityPresence';
import { PLAYER_START } from '@/lib/playerStart';
import { EMPTY_BOOK, type Course, type PositionBook } from '@/lib/positionEngine';
import { placeAll, positionWorld } from '@/lib/positionPlay';
import type { Connection, Entity, EntityStart, GameLocation, PersonaRef } from '@/types';

/** The seed's Start for this Routine, by weight. Without the winner the next best one wins, so no other result moves. */
function seededStart(starts: readonly EntityStart[], seed: string, entityId: string, routineId: string): EntityStart {
  const anyWeight = starts.some((s) => s.weight > 0);
  const scored = starts.map((start) => {
    const unit = hashUnit([seed, entityId, routineId, start.id]);
    // The lowest of exponential draws at rate `weight`; with no weight anywhere, every Start counts the same.
    const score = !anyWeight ? unit : start.weight > 0 ? -Math.log(1 - unit) / start.weight : Infinity;
    return { start, score };
  });
  return scored.reduce((best, next) => (next.score < best.score ? next : best)).start;
}

/** `course` with only the Starts that can place now, and each Routine of a Unique entity cut to the seed's Start.
 *  `startOn`: whether Player's Starting Location takes anybody. A follower goes with the player, so it needs none. */
const withSeededStarts = (course: Course, seed: string, startOn: boolean): Course => ({
  ...course,
  routines: course.routines.map((routine) => {
    const usable = routine.starts.filter((s) => s.place !== PLAYER_START || startOn || s.beginsFollowing);
    const starts = course.generic || !usable.length ? usable : [seededStart(usable, seed, course.id, routine.id)];
    return { ...routine, starts };
  }),
});

export interface StartPlacementInput {
  seed: string;
  /** The authored world's entities, locations and links. */
  entities: readonly Entity[];
  locations: readonly GameLocation[];
  connections: readonly Connection[];
  personaRef: PersonaRef;
  offLocationIds: ReadonlySet<string>;
  pick: RoutinePick;
  /** The story minute the game starts at. */
  now: number;
  /** The starting location, and where the player stands. */
  playerStart: string | undefined;
  playerAt: string | undefined;
}

/** The book a game starts with, placed from nothing. A location that is off takes nobody, unless the player stands
 *  there. */
export function startPlacement({
  seed, entities, locations, connections, personaRef, offLocationIds, pick, now, playerStart, playerAt,
}: StartPlacementInput): PositionBook {
  const off = [...offLocationIds].filter((id) => id !== playerAt);
  const isOn = (id: string) => !off.includes(id);
  const cast = positionedCast(entities, personaRef).map((entity) => off.reduce(withoutRoutinePlace, entity));
  const courses = castCourses(cast, [], pick).map((course) => withSeededStarts(course, seed, playerStart !== undefined && isOn(playerStart)));
  const world = positionWorld(
    courses, now, playerAt, locations.filter((l) => isOn(l.id)), connections.filter((c) => isOn(c.a) && isOn(c.b)), undefined, playerStart,
  );
  return placeAll(EMPTY_BOOK, {
    ...world,
    // The Start is in the key, so a Generic crowd does not make one pick for all its Entity Instances.
    randomFor: (entityId, routineId, startId) => () => hashUnit([seed, entityId, routineId, startId, now]),
  });
}
