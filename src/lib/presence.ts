import type { Connection, Entity, EntityHides, EntityPositions, GameLocation, GenericStates } from '@/types';
import { ancestors, parentLookup } from './ancestors';
import { isHiddenAt, positionsIn } from './entityPlaces';
import { findNameMatches } from './entityMatch';
import type { StrangerLabels } from './locationContext';
import { startPlacesOf } from './entityPlaces';
import { nameKey } from './nameKey';

/**
 * Scene Presence: for every entity, where it is, whether the player has met it, whether it is in scene, and
 * the label the player sees. Every player surface reads one of the three named sets; AI passes never do.
 */

/** How many recent turns keep a quiet entity in scene. */
export const IN_SCENE_TURNS = 3;

/** Where an entity stands relative to the player. */
export type Where = 'here' | 'connected' | 'elsewhere';

/** One assistant turn as presence reads it: who took part, and where it took place. */
export interface SceneTurn {
  participants: readonly string[];
  /** The character id of each participant, in the same order, where the turn's saved ids give one. */
  ids?: readonly (string | undefined)[];
  /** Absent on turns saved before the field; such a turn never cuts the window. */
  locationId?: string;
}

export interface PresenceInput {
  /** The authored cast, texts resolved. */
  entities: readonly Entity[];
  /** The runtime characters, texts resolved. */
  runtime: readonly Entity[];
  /** Where each positioned entity stands, runtime characters included. */
  positions: Readonly<EntityPositions>;
  /** Where each Generic entity's Generic Entity Instances stand. */
  generics: Readonly<GenericStates>;
  /** Whom the player hides, each with where. */
  hides: Readonly<EntityHides>;
  followers: readonly string[];
  locationId: string | null | undefined;
  locations: readonly Pick<GameLocation, 'id' | 'parentId' | 'isStarting'>[];
  connections: readonly Pick<Connection, 'a' | 'b'>[];
  /** The played persona's entity. */
  persona: Entity | null;
  /** The met-in-play list. */
  met: readonly string[];
  /** The latest alias each stranger was seen under, by entity id. */
  strangerAliases: StrangerLabels;
  /** The recorded turns, oldest first. */
  turns: readonly SceneTurn[];
}

export interface EntityPresence {
  entity: Entity;
  /** Where it stands. It stands nowhere the player hides it. */
  position: string[];
  where: Where;
  /** The player hides it here. */
  hidden: boolean;
  met: boolean;
  /** Whether the player knows the entity's name: met, or unmet with no Stranger Name. */
  known: boolean;
  inScene: boolean;
  /** What the player sees the entity as. Null for a stranger with no alias and no Stranger Name. */
  label: string | null;
}

export interface Presence {
  byId: ReadonlyMap<string, EntityPresence>;
  /** Everyone here with a label: In Scene first, then the quiet ones and the hidden ones together in cast order. */
  lookAround: EntityPresence[];
  /** Everyone here with a label who took part lately. */
  inScene: EntityPresence[];
  /** Everyone the player has met, wherever they are. */
  met: EntityPresence[];
  /** Everyone whose name the player knows, wherever they are. */
  known: EntityPresence[];
}

/** Whether `entity` hides its true name while unmet: it has a Stranger Name. */
const hidesName = (entity: Pick<Entity, 'strangerName'>): boolean => entity.strangerName !== undefined;

/** Whether `entity` has a face the player sees before meeting it, as an item's unidentified face. A Stranger
 *  Name that resolves blank still counts. */
export const hasStrangerFace = (entity: Pick<Entity, 'strangerName' | 'strangerDescription'>): boolean =>
  hidesName(entity) || !!entity.strangerDescription?.trim();

/** Whether the start rule meets `entity` under `persona`. Never stored. */
export function startsMet(
  entity: Entity,
  persona: Entity | null,
  locations: readonly Pick<GameLocation, 'id' | 'parentId' | 'isStarting'>[],
  runtime = false,
): boolean {
  if (runtime || !hasStrangerFace(entity)) return true;
  if (!persona) return false;
  const tied = entity.relationships?.some((r) => r.targetId === persona.id)
    || persona.relationships?.some((r) => r.targetId === entity.id);
  if (tied) return true;
  // Nearby and Nowhere meet nobody; each explicit pick covers its subtree.
  const picks = Array.isArray(entity.knownIn) ? new Set(entity.knownIn) : null;
  if (!picks?.size) return false;
  const parentOf = parentLookup(locations, (l) => l.parentId);
  const starts = startPlacesOf(persona, { locations });
  return starts.some((at) => [at, ...ancestors(at, parentOf)].some((id) => picks.has(id)));
}

/** Whether the player has met an entity: on the met-in-play list, or by the start rule. */
export function metCheck(
  met: readonly string[],
  persona: Entity | null,
  locations: readonly Pick<GameLocation, 'id' | 'parentId' | 'isStarting'>[],
  runtimeIds: ReadonlySet<string>,
): (entity: Entity) => boolean {
  const metIds = new Set(met);
  return (entity) => metIds.has(entity.id) || startsMet(entity, persona, locations, runtimeIds.has(entity.id));
}

/** The places one step from `locationId`: its parent, siblings, children and map connections. */
export function connectedPlaces(
  locationId: string,
  locations: readonly Pick<GameLocation, 'id' | 'parentId'>[],
  connections: readonly Pick<Connection, 'a' | 'b'>[],
): Set<string> {
  const parentId = locations.find((l) => l.id === locationId)?.parentId ?? null;
  const out = new Set<string>();
  if (parentId) out.add(parentId);
  for (const l of locations) {
    if (l.id === locationId) continue;
    if (l.parentId === locationId || (parentId && l.parentId === parentId)) out.add(l.id);
  }
  for (const c of connections) {
    if (c.a === locationId) out.add(c.b);
    if (c.b === locationId) out.add(c.a);
  }
  out.delete(locationId);
  return out;
}

/** The ids of everyone who took part in the in-scene window. A move ends the window for all but followers. */
function participantIds(
  turns: readonly SceneTurn[], locationId: string | null | undefined, cast: readonly Entity[], followers: ReadonlySet<string>,
): Set<string> {
  const idByName = new Map<string, string>();
  for (const e of cast) if (!idByName.has(nameKey(e.name))) idByName.set(nameKey(e.name), e.id);
  const out = new Set<string>();
  let cut = false;
  for (let i = turns.length - 1, seen = 0; i >= 0 && seen < IN_SCENE_TURNS; i--, seen++) {
    const turn = turns[i];
    if (turn.locationId !== undefined && turn.locationId !== locationId) cut = true;
    for (const [at, name] of turn.participants.entries()) {
      const id = turn.ids?.[at] ?? idByName.get(nameKey(name));
      if (id && (!cut || followers.has(id))) out.add(id);
    }
  }
  return out;
}

/** Later labels that repeat an earlier one take a count: "a gate guard", "a gate guard (2)". */
export function numbered<T extends { label: string }>(options: readonly T[]): T[] {
  const counts = new Map<string, number>();
  return options.map((option) => {
    const count = (counts.get(option.label) ?? 0) + 1;
    counts.set(option.label, count);
    return count > 1 ? { ...option, label: `${option.label} (${count})` } : option;
  });
}

/** What an unmet entity shows as: its latest story alias, else its Stranger Name, else nothing. */
function strangerLabel(entity: Entity, aliases: StrangerLabels): string | null {
  return aliases[entity.id]?.trim() || entity.strangerName?.trim() || null;
}

/** How the prompts name each entity that has a Stranger Name, by true name. Absent for everyone else, who
 *  keeps the narration test. */
export interface StrangerReveal {
  met: boolean;
  /** The label an unmet stranger is cast under; null when it has none. */
  label: string | null;
}

/** How the prompts see the entities that have a Stranger Name. */
export interface StrangersInPlay {
  /** The label each unmet stranger prints in every roster, by entity id. */
  labels: StrangerLabels;
  /** A lookup by true name: whether the entity is met, and its label while unmet. */
  reveal: (realName: string) => StrangerReveal | undefined;
}

/** The stranger labels every roster in play carries, from the met-in-play list and the played persona. */
export function labelsInPlay(
  entities: readonly Entity[],
  met: readonly string[],
  persona: Entity | null,
  locations: readonly Pick<GameLocation, 'id' | 'parentId' | 'isStarting'>[],
  runtimeIds: ReadonlySet<string>,
  aliases: StrangerLabels,
): StrangerLabels {
  return strangersInPlay(entities, metCheck(met, persona, locations, runtimeIds), aliases).labels;
}

/** The prompts' view of every entity that has a Stranger Name. */
export function strangersInPlay(
  entities: readonly Entity[],
  isMet: (entity: Entity) => boolean,
  aliases: StrangerLabels,
): StrangersInPlay {
  const labels: Record<string, string> = {};
  const byName = new Map<string, StrangerReveal>();
  for (const entity of entities) {
    if (!hidesName(entity)) continue;
    const met = isMet(entity);
    const label = met ? null : strangerLabel(entity, aliases);
    if (label) labels[entity.id] = label;
    if (!byName.has(nameKey(entity.name))) byName.set(nameKey(entity.name), { met, label });
  }
  return { labels, reveal: (realName) => byName.get(nameKey(realName)) };
}

/** Every entity's presence and the three named sets, in cast order. */
export function computePresence(input: PresenceInput): Presence {
  const { persona, locationId, locations } = input;
  const isMet = metCheck(input.met, persona, locations, new Set(input.runtime.map((e) => e.id)));
  const cast = [...input.entities, ...input.runtime].filter((e) => !e.customPersona && e.id !== persona?.id);
  const positionOf = positionsIn(input);
  const near = locationId ? connectedPlaces(locationId, locations, input.connections) : new Set<string>();
  const recentIds = participantIds(input.turns, locationId, cast, new Set(input.followers));

  const byId = new Map<string, EntityPresence>();
  for (const entity of cast) {
    const position = [...positionOf(entity)];
    const where: Where = locationId && position.includes(locationId) ? 'here'
      : position.some((id) => near.has(id)) ? 'connected' : 'elsewhere';
    const met = isMet(entity);
    const known = met || !hidesName(entity);
    const label = known ? entity.name : strangerLabel(entity, input.strangerAliases);
    const hidden = !!locationId && isHiddenAt(entity, input, locationId);
    byId.set(entity.id, { entity, position, where, hidden, met, known, inScene: where === 'here' && recentIds.has(entity.id), label });
  }
  const all = [...byId.values()];
  const shown = all.filter((p) => (p.where === 'here' || p.hidden) && p.label !== null);
  const inScene = shown.filter((p) => p.inScene);
  return {
    byId,
    lookAround: [...inScene, ...shown.filter((p) => !p.inScene)],
    inScene,
    met: all.filter((p) => p.met),
    known: all.filter((p) => p.known),
  };
}

/** The ids of the entities in `hereIds` that `narration` names, dialogue included. Authored aliases never
 *  introduce, and nobody elsewhere is introduced. */
export function introducedIds(narration: string, entities: readonly Entity[], hereIds: readonly string[]): string[] {
  const here = new Set(hereIds);
  const present = entities.filter((e) => here.has(e.id));
  const named = new Set(findNameMatches(narration, present.map((e) => e.name)).map((m) => m.name));
  return [...new Set(present.filter((e) => named.has(e.name)).map((e) => e.id))];
}

/** `aliases` with the alias each cast member carries for an unmet entity with a Stranger Name. The same record
 *  when nothing changes. */
export function strangerAliasesFromCast(
  aliases: StrangerLabels,
  cast: readonly { name: string; alias?: string; isPlayer?: boolean }[],
  entities: readonly Entity[],
  isMet: (entity: Entity) => boolean,
): StrangerLabels {
  let next = aliases;
  for (const member of cast) {
    const alias = member.alias?.trim();
    if (member.isPlayer || !alias) continue;
    const entity = entities.find((e) => nameKey(e.name) === nameKey(member.name));
    if (!entity || !hidesName(entity) || isMet(entity) || next[entity.id] === alias) continue;
    next = { ...next, [entity.id]: alias };
  }
  return next;
}

/** The live scene list after a move: the followers' rows only. The same array when every row stays. */
export function sceneAfterMove<R extends { name: string }>(rows: R[], followers: readonly string[], cast: readonly Entity[]): R[] {
  const following = new Set(followers);
  const kept = rows.filter((row) => cast.some((e) => following.has(e.id) && nameKey(e.name) === nameKey(row.name)));
  return kept.length === rows.length ? rows : kept;
}

/** `met` plus each of `ids` not already in it, in order. The same array when nobody new is met. */
export function withMet(met: readonly string[], ids: readonly string[]): readonly string[] {
  const known = new Set(met);
  const added: string[] = [];
  for (const id of ids) {
    if (known.has(id)) continue;
    known.add(id);
    added.push(id);
  }
  return added.length ? [...met, ...added] : met;
}
