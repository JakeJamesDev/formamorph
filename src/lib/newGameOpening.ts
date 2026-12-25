import { drawUnseenOpening, openingOwner, openingPool, startRead, type DrawnOpening, type PoolEntry, type UnseenDraw } from './openings';
import { drawnOpeningKey } from './drawnOpening';
import { evaluateGates, type InPlaySource } from './inPlayGates';
import { playedEntityIdOf } from './inPlayWorld';
import type { GateInput } from './traitGates';
import { customPersonaEntity } from './blueprints';
import { resolvePersona, type PersonaPick, type ResolvedPersona } from './persona';
import type { PlacesOf } from './entityPlaces';
import type { Entity, GameLocation, PersonaRef, WorldOverview } from '@/types';

export interface NewGameOpeningSources {
  pick: PersonaPick;
  /** The authored world's entities. No persona is in state yet when a new game seeds. */
  worldEntities: Entity[];
  overview: WorldOverview | null | undefined;
  /** The authored world's locations; the starting location's own openings join the pool. */
  locations?: readonly GameLocation[];
  startingLocationId: string | null | undefined;
  /** Where each world entity stands when the story opens. Absent, `passes` judges it per row. */
  placesOf?: PlacesOf;
  passes?: (row: PoolEntry) => boolean;
  picked: readonly Entity[];
  random: () => number;
}

/** Whether any Condition anywhere in `value` reads the Drawn Opening. */
export const readsDrawnOpening = (value: unknown): boolean => {
  if (!value || typeof value !== 'object') return false;
  if ((value as { kind?: unknown }).kind === 'opening') return true;
  return Object.values(value).some(readsDrawnOpening);
};

/** `build` once for every start the rows read apart: the Time, the Weather, and in a `conditioned` world the Drawn
 *  Opening. Absent a row, the world's defaults. */
export function startsByRead<T>(
  overview: WorldOverview | null | undefined, conditioned: boolean, build: (row: DrawnOpening | undefined, isDefault: boolean) => T,
): (row?: DrawnOpening) => T {
  const keyOf = (row?: DrawnOpening) => {
    const { daypart, weather } = startRead(row?.opening, overview);
    return JSON.stringify([daypart, weather, conditioned && row ? drawnOpeningKey(row) : null]);
  };
  const cache = new Map<string, { start: T }>();
  return (row) => {
    const key = keyOf(row);
    let held = cache.get(key);
    if (!held) {
      held = { start: build(row, key === keyOf()) };
      cache.set(key, held);
    }
    return held.start;
  };
}

/** What the gates switch off under a row's `gate`. A location that is off stays off where the player stands. */
export function switchedOff(source: InPlaySource, personaRef: PersonaRef, gate: GateInput) {
  const { offEntityIds, offLocationIds } = evaluateGates(source, { playedEntityId: playedEntityIdOf(personaRef, source.entities), gate });
  return { offEntityIds, offLocationIds };
}

/** The start under one row, as far as its owner is judged by it. */
export interface RowStart {
  offEntityIds: ReadonlySet<string>;
  offLocationIds: ReadonlySet<string>;
  placesOf: PlacesOf;
}

/** Whether a row's owner is on, and at the starting location, under `under(row)`: the start under that row. The
 *  world's rows and Self rows always pass, and an added library character need only be on. */
export function rowPasses(
  { worldEntities, picked, startingLocationId }: Pick<NewGameOpeningSources, 'worldEntities' | 'picked' | 'startingLocationId'>,
  under: (row: PoolEntry) => RowStart,
): (row: PoolEntry) => boolean {
  return (row) => {
    const { ownerId, locationId, opening } = row;
    if (opening.self || (ownerId === null && locationId === undefined)) return true;
    const start = under(row);
    if (locationId !== undefined) return !start.offLocationIds.has(locationId);
    if (ownerId === null || start.offEntityIds.has(ownerId)) return false;
    if (picked.some((e) => e.id === ownerId)) return true;
    const entity = worldEntities.find((e) => e.id === ownerId);
    return !!entity && !!startingLocationId && start.placesOf(entity).includes(startingLocationId);
  };
}

/** The rows a new game draws from, with what resolved to build them. The persona resolves first, so the
 *  pool reads its cast. The Test Bench reads this too, so it lists what play draws. */
export function newGamePool(
  sources: Omit<NewGameOpeningSources, 'random'>,
): { persona: ResolvedPersona | null; cast: Entity[]; customPersona: Entity | undefined; pool: PoolEntry[] } {
  const { pick, worldEntities, overview, locations, startingLocationId, placesOf, passes, picked } = sources;
  const { persona, cast } = resolvePersona(pick.ref, worldEntities, pick.libraryEntity ? [pick.libraryEntity] : []);
  const customPersona = customPersonaEntity(worldEntities);
  const pool = openingPool({ overview, entities: cast, locations, startingLocationId, placesOf, passes, picked, persona, customPersona });
  return { persona, cast, customPersona, pool };
}

/** The first draw of a new game. Page one renders the persona's name. `owner` is the entity whose row was
 *  drawn, which the Entity Name chip names. */
export function drawNewGameOpening(
  sources: NewGameOpeningSources,
): { persona: ResolvedPersona | null; draw: UnseenDraw; owner: Entity | null } {
  const { picked, random } = sources;
  const { persona, cast, customPersona, pool } = newGamePool(sources);
  const draw = drawUnseenOpening(pool, [], random);
  return { persona, draw, owner: openingOwner(draw.ownerId, [...cast, ...picked], persona, customPersona) };
}
