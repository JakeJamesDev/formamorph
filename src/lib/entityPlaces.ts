import type { Connection, Entity, EntityHides, EntityRoutine, EntityStart, GameLocation, GenericStates } from "@/types";
import { PLAYER_START } from "@/lib/playerStart";
import { everyStart, isGeneric, isUnique, routinePlaces, ungatedPick, withBeginsFollowing, type RoutinePick } from "@/lib/entityKind";
import type { Standings } from "@/lib/entityPresence";
import { startingLocationIds } from "@/lib/locationGraph";
import { NO_HIDES } from "@/lib/entityHides";
import { placesAtStart, placesOf, rollable, startReach, type PositionBook } from "@/lib/positionEngine";
import { openingBook, withoutOffLocations } from "@/lib/positionPlay";

/**
 * Entity Places: where an entity is (ADR-0017). Four questions, each its own answer: Position (where it stands now),
 * Sample Placement (where authoring places it at the start of the story), Presence (every place it can be, with its
 * reasons) and Start places (where it can begin). `canStartAt` narrows Start places to one story minute. An entity with no kind answers all four from its stored membership
 * list, which only this module reads and writes; an entity with a kind stores none. "Who is at a place" inverts any
 * of them, in cast order (ADR-0003).
 */

/** The entity fields every answer reads. */
export type PlacedEntity = Pick<Entity, "id" | "kind" | "routines" | "locations">;

/** The places and links an answer reads. Starting locations count where Player's Starting Location stands. */
export interface PlacesWorld {
  locations: readonly Pick<GameLocation, "id" | "parentId" | "isStarting">[];
  connections: readonly Connection[];
}

/** One answer's places for each entity, in order. */
export type PlacesOf = (entity: PlacedEntity) => readonly string[];

const unique = (ids: Iterable<string>): string[] => [...new Set(ids)];

/** Whether `entity` has a kind the engine runs; any other entity answers from its membership. */
const hasKind = (entity: PlacedEntity): boolean => isUnique(entity) || isGeneric(entity);

/** An entity with no kind's stored membership. */
const membership = (entity: PlacedEntity): string[] => [...(entity.locations ?? [])];

/** Where `entity` stands in `standings`: a Unique entity at its one place, a Generic entity at each place a Generic
 *  Entity Instance stands, once. An entity with a kind and no Position stands nowhere (Q10). An entity with no kind
 *  stands at its own Position when it has one, a runtime character's included, else at its membership. An entity the
 *  player hides at a place does not stand there. */
export function positionOf(entity: PlacedEntity, { positions, generics, hides }: Standings): string[] {
  const entityInstances = generics[entity.id];
  return positionAmong(
    entity, positions, entityInstances ? { [entity.id]: Object.values(entityInstances).flatMap((g) => g.position ?? []) } : {}, hides,
  );
}

/** Whether the player hides `entity` at `place` while a body of it stands there. */
export const isHiddenAt = (entity: PlacedEntity, standings: Standings, place: string): boolean =>
  standings.hides[entity.id] === place && positionOf(entity, { ...standings, hides: NO_HIDES }).includes(place);

/** The Generic Entity Instances in `standings`, each hidden one with no place. */
export function shownGenerics({ generics, hides }: Pick<Standings, "generics" | "hides">): GenericStates {
  const out: GenericStates = { ...generics };
  for (const [id, hiddenAt] of Object.entries(hides)) {
    if (!out[id]) continue;
    out[id] = Object.fromEntries(Object.entries(out[id]).map(([startId, { position, ...state }]) =>
      [startId, position === undefined || position === hiddenAt ? state : { ...state, position }]));
  }
  return out;
}

/** `positionOf` over a reader that keeps only the places each Generic entity's Generic Entity Instances stand at. */
export function positionAmong(
  entity: PlacedEntity, positions: Readonly<Record<string, string>>, genericPlaces: Readonly<Record<string, readonly string[]>>,
  hides: Readonly<EntityHides>,
): string[] {
  const at = positions[entity.id];
  const places = genericPlaces[entity.id];
  const stands = at !== undefined ? [at] : places ? unique(places) : hasKind(entity) ? [] : membership(entity);
  const hiddenAt = hides[entity.id];
  return hiddenAt === undefined ? stands : stands.filter((place) => place !== hiddenAt);
}

/** The Position answer over `standings`. */
export const positionsIn = (standings: Standings): PlacesOf => (entity) => positionOf(entity, standings);

/** The story minute a game starts at, and the locations off then. Absent, 8 AM with every location on. */
export interface SampleStart {
  now?: number;
  offLocationIds?: ReadonlySet<string>;
}

/** The Sample Placement of `cast` for a story that begins at `playerStart`: from the Routine `pick` applies at the
 *  authored start, a Unique entity from its first Start and a Generic entity from all of them, as a new game opens (Q18). */
export const samplePlacement = (...args: Parameters<typeof sampleBook>): PlacesOf => positionsIn(sampleBook(...args));

/** The Position Book behind {@link samplePlacement}. */
export function sampleBook(
  cast: readonly Entity[], world: PlacesWorld, playerStart: string | undefined, pick: RoutinePick = ungatedPick,
  { now, offLocationIds }: SampleStart = {},
): PositionBook {
  // A reader of the In-Play World has no off location in `world`, so a place it lacks counts as off.
  const known = new Set([...world.locations.map((l) => l.id), PLAYER_START]);
  const off = new Set([...offLocationIds ?? [], ...cast.filter(hasKind).flatMap(namedPlacesOf).filter((id) => !known.has(id))]);
  const on = withoutOffLocations(cast, world.locations, world.connections, off, playerStart);
  return openingBook(on.cast, on.locations, on.connections, playerStart, pick, now);
}

/** Why an entity can be at a place, each with the Routine it comes from (Q18). `begins`: the Routine's Starts that
 *  begin there. `row`: a Schedule row that names it. `traversable`: the Routine's Traversable lists it. `member`: an
 *  entity with no kind belongs there. */
export type PresenceReason =
  | { kind: "begins"; routineId: string; startIds: string[] }
  | { kind: "row"; routineId: string; startId: string; rowId: string }
  | { kind: "traversable"; routineId: string }
  | { kind: "member" };

/** A place an entity can be, with each reason in the order begins, rows, Traversable. */
export interface PresencePlace {
  place: string;
  reasons: PresenceReason[];
}

/** Every place an entity can be, over every Routine. `anywhere`: some Routine's Traversable is Anywhere, which adds no place. */
export interface Presence {
  places: PresencePlace[];
  anywhere: boolean;
}

/** The places `start` begins at: the starting locations for Player's Starting Location. */
const beginsAt = (start: Pick<EntityStart, "place">, world: Pick<PlacesWorld, "locations">): string[] =>
  (start.place === PLAYER_START ? startingLocationIds(world.locations) : [start.place]);

/** Each place `start`'s rows name, once per row, and whether the Start reaches it. A Player's Starting Location
 *  Start reaches every place (Q18). */
function* rowPlaces(start: EntityStart, reachOf: ReachOf) {
  const reach = reachOf(start.place);
  for (const row of start.schedule) {
    for (const place of unique(placesOf(row.action))) yield { row, place, reached: reach.has(place) };
  }
}

/** The places the rows of a Start at `place` may use. */
type ReachOf = (place: string) => ReadonlySet<string>;

const reachIn = (world: PlacesWorld): ReachOf => (place) => startReach(place, world);

/** Each row place Presence leaves out because its Start has no path there (Q8). A Start at a place the world lacks counts none. */
export function unreachedRowPlaces(entity: PlacedEntity, world: PlacesWorld): string[] {
  if (!hasKind(entity)) return [];
  const known = new Set(world.locations.map((l) => l.id));
  return unique(everyStart(entity)
    .filter((start) => start.place === PLAYER_START || known.has(start.place))
    .flatMap((start) => [...rowPlaces(start, reachIn(world))].filter(({ place, reached }) => !reached && known.has(place)).map(({ place }) => place)));
}

/** The Presence of `entity` in `world`, the union over every Routine (Q18): only places the world has (Q19), in the
 *  order Starts, rows, Traversable first name them. A row place with no path from its Start is left out (Q8); a
 *  Player's Starting Location Start checks none (Q18). */
export function presenceOf(entity: PlacedEntity, world: PlacesWorld, reachOf = reachIn(world)): Presence {
  const known = new Set(world.locations.map((l) => l.id));
  if (!hasKind(entity)) {
    const places = unique(membership(entity)).filter((place) => known.has(place));
    return { places: places.map((place) => ({ place, reasons: [{ kind: "member" }] })), anywhere: false };
  }
  const found = new Map<string, { begins: Map<string, string[]>; rows: PresenceReason[]; traversable: string[] }>();
  const at = (place: string) => {
    let entry = found.get(place);
    if (!entry) found.set(place, (entry = { begins: new Map(), rows: [], traversable: [] }));
    return entry;
  };
  let anywhere = false;
  for (const routine of entity.routines ?? []) {
    for (const start of routine.starts) {
      for (const place of beginsAt(start, world)) {
        const begins = at(place).begins;
        begins.set(routine.id, [...begins.get(routine.id) ?? [], start.id]);
      }
      for (const { row, place, reached } of rowPlaces(start, reachOf)) {
        if (reached) at(place).rows.push({ kind: "row", routineId: routine.id, startId: start.id, rowId: row.id });
      }
    }
    const traversable = isUnique(entity) ? routine.traversable ?? [] : [];
    if (traversable === "anywhere") anywhere = true;
    else for (const place of traversable) at(place).traversable.push(routine.id);
  }
  const places = [...found].filter(([place]) => known.has(place)).map(([place, entry]): PresencePlace => ({
    place,
    reasons: [
      ...[...entry.begins].map(([routineId, startIds]) => ({ kind: "begins" as const, routineId, startIds })),
      ...entry.rows,
      ...entry.traversable.map((routineId) => ({ kind: "traversable" as const, routineId })),
    ],
  }));
  return { places, anywhere };
}

/** `presenceOf` over one world that does not change, each entity's Presence and each Start place's reach worked out once. */
export function presenceReader(world: PlacesWorld): (entity: PlacedEntity) => Presence {
  const reaches = new Map<string, ReadonlySet<string>>();
  const reach = reachIn(world);
  const reachOf: ReachOf = (place) => {
    let found = reaches.get(place);
    if (!found) reaches.set(place, (found = reach(place)));
    return found;
  };
  const read = new Map<PlacedEntity, Presence>();
  return (entity) => {
    let found = read.get(entity);
    if (!found) read.set(entity, (found = presenceOf(entity, world, reachOf)));
    return found;
  };
}

/** Every place id `entity` names, whether or not a world has it: every Routine's Starts (Player's Starting Location is
 *  no place), rows and Traversable list, or an entity with no kind's membership. No world and no path check (Q19). */
export function namedPlacesOf(entity: PlacedEntity): string[] {
  if (!hasKind(entity)) return unique(membership(entity));
  const traversed = (entity.routines ?? []).flatMap((routine) => (Array.isArray(routine.traversable) ? routine.traversable : []));
  return unique([...routinePlaces(everyStart(entity)), ...traversed]);
}

/** The Presence answer over `world`, as places alone. */
export const presenceIn = (world: PlacesWorld): PlacesOf => (entity) => presenceOf(entity, world).places.map((p) => p.place);

/** Where `entity` can begin under any Routine, in Start order, each place once: Player's Starting Location stands for the starting
 *  locations (Q16). An entity with no kind begins at its membership. */
export function startPlacesOf(entity: PlacedEntity, world: Pick<PlacesWorld, "locations">): string[] {
  if (!hasKind(entity)) return unique(membership(entity));
  return unique(everyStart(entity).flatMap((start) => beginsAt(start, world)));
}

/** The Starts of `routine` a new game can place `entity` from: each one a roll can give, or all of a Generic entity's.
 *  A Generic entity never follows, whatever a Start kept from before it was Generic. */
export const startsInGame = (entity: Pick<Entity, "kind">, routine: Pick<EntityRoutine, "starts">): readonly EntityStart[] =>
  (isGeneric(entity) ? routine.starts.map((start) => withBeginsFollowing(start, false)) : rollable(routine.starts));

/** Whether `entity` can stand at `place` when a new game begins there at `now`, over every Routine and every Start a
 *  roll can give. No gate is read. An entity with no kind stands at its membership at any time. */
export function canStartAt(entity: PlacedEntity, world: PlacesWorld, place: string, now: number): boolean {
  if (!hasKind(entity)) return membership(entity).includes(place);
  return (entity.routines ?? [])
    .flatMap((routine) => startsInGame(entity, routine))
    .some((start) => placesAtStart(start, now, place, world).includes(place));
}

/** The ids of `cast` that `placesOf` puts at `place`, in cast order. Empty for no place. */
export function idsAt(place: string | null | undefined, cast: readonly PlacedEntity[], placesOf: PlacesOf): string[] {
  if (!place) return [];
  return cast.filter((entity) => placesOf(entity).includes(place)).map((entity) => entity.id);
}

/** The ids of `cast` that `placesOf` puts at any of `places`, each once, in cast order. */
export function idsAtAny(places: readonly string[], cast: readonly PlacedEntity[], placesOf: PlacesOf): string[] {
  const scope = new Set(places);
  return cast.filter((entity) => placesOf(entity).some((place) => scope.has(place))).map((entity) => entity.id);
}

/** `entity` belonging to exactly `places`, deduped. An empty list drops the field, so an entity placed nowhere
 *  exports as clean as one that never had a membership. */
export function withMembership<E extends Pick<Entity, "locations">>(entity: E, places: readonly string[]): E {
  const locations = unique(places);
  if (locations.length) return { ...entity, locations };
  const { locations: _none, ...rest } = entity;
  return rest as E;
}

/** `entity` without a stored membership list. The same entity when it holds none. */
export function withoutMembership<E extends Pick<Entity, "locations">>(entity: E): E {
  return "locations" in entity ? withMembership(entity, []) : entity;
}
