import { createKeyedRecordStore, createStoredString } from './keyedStorage';
import { customPersonaEntity } from './blueprints';
import { startPlacesOf } from './entityPlaces';
import type { Entity, GameLocation, PersonaRef, StartPersona, WorldOverview } from '@/types';
import { PLAYER_START } from '@/lib/playerStart';
import { startsOf, withFirstStarts } from '@/lib/entityKind';

/** The world's Starting Persona. An absent or malformed value is the player's default. */
export function worldStartPersona(overview: Pick<WorldOverview, 'startPersona'> | undefined): StartPersona | undefined {
  const value = overview?.startPersona;
  if (value?.source === 'none') return { source: 'none' };
  if (value?.source === 'world' && typeof value.entityId === 'string') return { source: 'world', entityId: value.entityId };
  return undefined;
}

/** The personas a picker lists, beside None. */
export interface PersonaOffer<T> {
  world: readonly T[];
  library: readonly T[];
  /** The Custom Persona entity, which stands in None's place. */
  custom?: T;
}

/** A picker has something to pick: None alone is no choice, but the Custom Persona entity's row is one. */
export function hasPersonaChoice(offer: PersonaOffer<unknown>): boolean {
  return offer.world.length + offer.library.length > 0 || offer.custom !== undefined;
}

/** Whether two refs name the same pick, an entered name or description included. */
export function samePersonaRef(a: PersonaRef, b: PersonaRef): boolean {
  if (a.source !== b.source) return false;
  if (a.source === 'none' && b.source === 'none') return (a.name ?? '') === (b.name ?? '') && (a.description ?? '') === (b.description ?? '');
  return a.source !== 'none' && b.source !== 'none' && a.entityId === b.entityId;
}

/** A key two references share exactly when `samePersonaRef` holds. */
export const personaKey = (ref: PersonaRef): string =>
  JSON.stringify(ref.source === 'none' ? ['none', ref.name ?? '', ref.description ?? ''] : [ref.source, ref.entityId]);

/** The inputs of the preselect rule, shared by the enter-world step and Quick Start. */
export interface PersonaChoices {
  /** The world's Starting Persona. */
  start: StartPersona | undefined;
  /** This world's last pick on this device. */
  remembered: PersonaRef | undefined;
  /** The global default: a library entity id. */
  globalDefault: string | undefined;
  /** The persona ids the picker offers: the world's marked entities and the library personas, and whether a
   *  Custom Persona entity stands in None's place. */
  available: { world: string[]; library: string[]; custom?: boolean };
}

const NONE: PersonaRef = { source: 'none' }; // eslint-disable-line no-restricted-syntax -- a persona source id, not text

/** The persona the picker starts on: the world's remembered pick, then the world's Starting Persona, then the
 *  global default, then None. A pick the picker does not offer falls through to the next rule. */
export function preselectPersona({ start, remembered, globalDefault, available }: PersonaChoices): PersonaRef {
  if (!hasPersonaChoice({ ...available, custom: available.custom || undefined })) return NONE;
  const offered = (ref: PersonaRef) => ref.source === 'none' || available[ref.source].includes(ref.entityId);
  if (remembered && offered(remembered)) return remembered;
  if (start && offered(start)) return start;
  if (globalDefault && available.library.includes(globalDefault)) return { source: 'library', entityId: globalDefault };
  return NONE;
}

/** The persona's Start places the world still has, in Start order, leaving out Player's Starting Location (Q28). */
const namedStartPlaces = (entity: Entity, locations: readonly GameLocation[]): string[] => {
  const named = withFirstStarts(entity, startsOf(entity).filter((start) => start.place !== PLAYER_START));
  return startPlacesOf(named, { locations }).filter((id) => locations.some((l) => l.id === id));
};

/** Where a world persona begins: the first of its named Start places that is a starting location, else the first
 *  of them, else null. */
export function personaStartLocation(entity: Entity, locations: readonly GameLocation[]): string | null {
  const own = namedStartPlaces(entity, locations);
  return own.find((id) => locations.some((l) => l.id === id && l.isStarting)) ?? own[0] ?? null;
}

/** What a persona pick reads to preselect a starting location. */
export interface PersonaPickContext {
  worldEntities: readonly Entity[];
  locations: readonly GameLocation[];
  /** The ids of the locations open at the start. Absent, every location is open. */
  openIds?: ReadonlySet<string>;
}

const openPlaces = ({ locations, openIds }: PersonaPickContext) => (openIds ? locations.filter((l) => openIds.has(l.id)) : locations);

/** The entity whose start places a pick reads: the picked world persona, else the Custom Persona, which stands
 *  in for None and for a library persona. */
export const startingPersona = (ref: PersonaRef, worldEntities: readonly Entity[]): Entity | undefined =>
  ref.source === 'world' ? worldEntities.find((e) => e.id === ref.entityId) : customPersonaEntity(worldEntities);

/** The locations the Starting Location step lists, in world order: the flagged ones, plus every start place of
 *  the pick's persona. */
export function offeredStartLocations<L extends GameLocation>(
  ref: PersonaRef, { worldEntities, locations }: { worldEntities: readonly Entity[]; locations: readonly L[] },
): L[] {
  const persona = startingPersona(ref, worldEntities);
  const own = new Set(persona ? startPlacesOf(persona, { locations }) : []);
  return locations.filter((l) => l.isStarting || own.has(l.id));
}

/** The start the step shows selected: the pick while the step lists it, else Random (Q10). */
export function listedStartId(ref: PersonaRef, current: string | null, context: PersonaPickContext): string | null {
  const listed = offeredStartLocations(ref, { worldEntities: context.worldEntities, locations: openPlaces(context) });
  return listed.some((l) => l.id === current) ? current : null;
}

/** The starting location after a persona pick. A location the new persona does not list, open or not, drops to
 *  its own open start, else Random. Otherwise a persona with an open start preselects it until the player picks
 *  a location by hand, and a hand pick is kept while it is closed (D8). */
export function locationForPersonaPick({ ref, current, locationChosen, ...context }: {
  ref: PersonaRef;
  current: string | null;
  /** The player picked the location by hand in this step. */
  locationChosen: boolean;
} & PersonaPickContext): { locationId: string | null; locationChosen: boolean } {
  const persona = startingPersona(ref, context.worldEntities);
  const own = persona ? personaStartLocation(persona, openPlaces(context)) : null;
  if (current !== null && !offeredStartLocations(ref, context).some((l) => l.id === current)) {
    return { locationId: own, locationChosen: false };
  }
  if (locationChosen) return { locationId: current, locationChosen };
  return { locationId: own ?? current, locationChosen };
}

/** The added characters without the library persona: one entity fills one role per playthrough. */
export function withoutPersona(entityIds: Set<string>, persona: PersonaRef): Set<string> {
  if (persona.source !== 'library' || !entityIds.has(persona.entityId)) return entityIds;
  const next = new Set(entityIds);
  next.delete(persona.entityId);
  return next;
}

const WORLD_PERSONA_KEY = 'FORMAMORPH_worldPersona';
const DEFAULT_PERSONA_KEY = 'FORMAMORPH_defaultPersona';
const worldPersonas = createKeyedRecordStore('local', WORLD_PERSONA_KEY);

const isPersonaRef = (value: unknown): value is PersonaRef => {
  if (typeof value !== 'object' || value === null) return false;
  const ref = value as Record<string, unknown>;
  if (ref.source === 'none') return true;
  return (ref.source === 'world' || ref.source === 'library') && typeof ref.entityId === 'string';
};

/** This world's last pick on this device, None included. */
export function readWorldPersona(worldId: string): PersonaRef | undefined {
  const stored = worldPersonas.read(worldId);
  return isPersonaRef(stored) ? stored : undefined;
}

export function rememberWorldPersona(worldId: string, ref: PersonaRef): void {
  worldPersonas.write(worldId, ref);
}

/** The global default persona's library id. Device-local, never exported. */
const defaultPersona = createStoredString('local', DEFAULT_PERSONA_KEY);

export const readDefaultPersona = (): string | undefined => defaultPersona.read();
export const setDefaultPersona = (entityId: string): void => defaultPersona.write(entityId);
export const clearDefaultPersona = (): void => defaultPersona.clear();
