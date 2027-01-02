import type { Connection, Entity, GameLocation, ConditionOwner, Stat, Condition, Requirement } from '@/types';
import { ancestors, parentLookup } from './ancestors';
import { applyingRoutine, type RoutinePick } from './entityKind';
import { presenceOf } from './entityPlaces';
import { locationRuleStates } from './imageVisibility';
import { unnamedLocation } from './locationCanvas';
import { parentIndex } from './locationGraph';
import { conditionsOf } from './requirements';
import type { OwnerId } from './scope';
import type { StatGatesOff } from './traitEffects';
import { ruleStates, type GateInput, type GateState } from './traitGates';

/** The authored lists the gates read. */
export interface InPlaySource {
  entities: readonly Entity[];
  locations: readonly GameLocation[];
  connections: readonly Connection[];
  /** The library and runtime entities the playthrough holds, each gated by its own Requirements. */
  others?: readonly Entity[];
  /** Each holder of a stat with an Enabled gate: null for the world stats, else the entity's id. Absent, none. */
  statHolders?: readonly StatGateHolder[];
}

/** One holder's stats as their Enabled gates read them. */
export interface StatGateHolder {
  ownerId: OwnerId;
  stats: readonly Pick<Stat, 'id' | 'enabledWhen'>[];
}

/** The playthrough state the gates read. */
export interface InPlayState {
  /** The entity the player plays, which is always on. */
  playedEntityId?: string | null;
  /** Where the player stands: it and its subtree stay on while they stand there (Q10, Q49). */
  playerAt?: string | null;
  /** Every owner's traits, stats, clock and items as committed, off entities' frozen (Q47). Absent, no gate is
   *  read and everything is on. */
  gate?: GateInput;
}

/** What the gates decided: the ids switched off and the locations locked. */
export interface GateVerdicts {
  offEntityIds: ReadonlySet<string>;
  offLocationIds: ReadonlySet<string>;
  /** Each locked location: one whose own Lock gate fails, and every location below it (Q53). */
  lockedLocationIds: ReadonlySet<string>;
  /** The locations whose own Lock gate fails, each with its gate, which the lock line reads. */
  lockRoots: ReadonlyMap<string, GateState>;
  /** On entities whose every place is off: in no scene and out of the AI's reach, their stats still running (Q27). */
  strandedEntityIds: ReadonlySet<string>;
  /** Each entity with a Routine gate → the id of its applying Routine, null when none holds (Q3, Q9). An entity
   *  absent here plays its first Routine with a Start. */
  routineIds: ReadonlyMap<string, string | null>;
  /** Each holder's stats whose Enabled gate fails. */
  offStats: StatGatesOff;
}

const NO_STATS: StatGatesOff = { global: new Set(), owners: {} };
const NONE: ReadonlySet<string> = new Set();
const NO_ROUTINES: ReadonlyMap<string, string | null> = new Map();
export const ALL_OPEN: GateVerdicts = {
  offEntityIds: NONE, offLocationIds: NONE, lockedLocationIds: NONE, lockRoots: new Map(), strandedEntityIds: NONE, routineIds: NO_ROUTINES, offStats: NO_STATS,
};

/** Whether the entity, location or stat carries an Enabled gate with any Requirement. */
export const hasEnabledGate = (host: Pick<Entity | GameLocation | Stat, 'enabledWhen'>): boolean => !!host.enabledWhen?.length;

/** Whether the location carries a Lock gate with any Requirement. */
export const hasLockGate = (location: Pick<GameLocation, 'unlockedWhen'>): boolean => !!location.unlockedWhen?.length;

/** The nearest location above `id` that `hasGate` accepts, or undefined. */
export function gatedLocationAbove(
  locations: readonly GameLocation[], id: string, hasGate: (location: GameLocation) => boolean,
): GameLocation | undefined {
  const byId = new Map(locations.map((l) => [l.id, l]));
  for (const above of ancestors(id, parentLookup(locations, (l) => l.parentId))) {
    const location = byId.get(above);
    if (location && hasGate(location)) return location;
  }
  return undefined;
}

/** What to call the location above `id` whose `hasGate` gate also holds it, or undefined. `label` reads its authored name. */
export function followedLocationName(
  locations: readonly GameLocation[], id: string, hasGate: (location: GameLocation) => boolean, label: (name: string) => string,
): string | undefined {
  const above = gatedLocationAbove(locations, id, hasGate);
  return above && (label(above.name).trim() || unnamedLocation());
}

/** Whether any of the entity's Routines has Requirements. */
export const hasRoutineGate = (entity: Pick<Entity, 'routines'>): boolean => !!entity.routines?.some((routine) => routine.requires?.length);

/** Whether the entity carries an Enabled gate or a Routine gate. */
export const hasAnyGate = (entity: Pick<Entity, 'enabledWhen' | 'routines'>): boolean => hasEnabledGate(entity) || hasRoutineGate(entity);

/** Whether the world needs a gate input: some entity carries an Enabled or Routine gate, or a location an Enabled or Lock gate. */
export const worldHasGates = (
  entities: readonly Pick<Entity, 'enabledWhen' | 'routines'>[], locations: readonly Pick<GameLocation, 'enabledWhen' | 'unlockedWhen'>[],
) => entities.some(hasAnyGate) || locations.some((l) => hasEnabledGate(l) || hasLockGate(l));

/** Whether a location's Enabled Requirements hold: a blank owner reads the played persona (Q29). No Requirements = on. */
export const locationGateHolds = (input: GateInput, requirements: readonly Requirement[] | undefined): boolean =>
  !requirements?.length || locationRuleStates(input, requirements).some((requirement) => requirement.holds);

/** `roots` and every location below them. */
function withSubtrees(roots: ReadonlySet<string>, locations: readonly Pick<GameLocation, 'id' | 'parentId'>[]): Set<string> {
  const out = new Set(roots);
  const { childrenOf } = parentIndex(locations);
  const queue = [...roots];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    for (const child of childrenOf.get(id) ?? []) if (!out.has(child)) { out.add(child); queue.push(child); }
  }
  return out;
}

/** The off locations: each one whose gate fails with its subtree (Q2), less the player's place and its subtree (Q49). */
function offLocations(source: InPlaySource, gate: GateInput, playerAt: string | null | undefined): Set<string> {
  const failed = new Set(source.locations.filter((l) => !locationGateHolds(gate, l.enabledWhen)).map((l) => l.id));
  if (!failed.size) return failed;
  const off = withSubtrees(failed, source.locations);
  if (playerAt && off.has(playerAt)) for (const id of withSubtrees(new Set([playerAt]), source.locations)) off.delete(id);
  return off;
}

/** The locations whose own Lock gate fails, with its gate: a blank owner reads the played persona (Q29). */
function lockRootsOf(source: InPlaySource, gate: GateInput): Map<string, GateState> {
  const roots = new Map<string, GateState>();
  for (const location of source.locations) {
    if (!hasLockGate(location)) continue;
    const requirements = locationRuleStates(gate, location.unlockedWhen ?? []);
    if (!requirements.some((requirement) => requirement.holds)) roots.set(location.id, { unlocked: false, requirements });
  }
  return roots;
}

/** A location's lock gate with its clauses in the UI Language, for the lock line on screen. */
export const lockGateOnScreen = (gate: GateInput, location: Pick<GameLocation, 'unlockedWhen'>): GateState =>
  ({ unlocked: false, requirements: locationRuleStates(gate, location.unlockedWhen ?? [], 'ui') });

/** The on entities whose places all lie in `offLocations`. One with no places, or Traversable anywhere, never is (Q50). */
function strandedEntities(
  source: InPlaySource, offLocationIds: ReadonlySet<string>, offEntityIds: ReadonlySet<string>, playedEntityId: string | null | undefined,
): Set<string> {
  const stranded = new Set<string>();
  const world = { locations: source.locations, connections: source.connections };
  for (const entity of source.entities) {
    if (entity.id === playedEntityId || offEntityIds.has(entity.id)) continue;
    const { places, anywhere } = presenceOf(entity, world);
    if (!anywhere && places.length && places.every((p) => offLocationIds.has(p.place))) stranded.add(entity.id);
  }
  return stranded;
}

/** Whether `requirements`, read from `entityId`, hold: a blank owner reads the entity itself (Q29). No Requirements = on. */
export const entityGateHolds = (input: GateInput, entityId: string, requirements: readonly Requirement[] | undefined): boolean =>
  !requirements?.length || ruleStates(input, entityId, requirements).some((requirement) => requirement.holds);

/** Whether a stat's Enabled Requirements hold for its holder: a blank owner reads the player for a world stat, else the
 *  entity that holds it. No Requirements = on. */
export const statGateHolds = (input: GateInput, ownerId: OwnerId, requirements: readonly Requirement[] | undefined): boolean =>
  (ownerId === null ? locationGateHolds(input, requirements) : entityGateHolds(input, ownerId, requirements));

/** Every holder of a gated stat: the world, then each entity by its own stats. One with none is left out. */
export function statGateHolders(worldStats: readonly Stat[], entities: readonly Pick<Entity, 'id' | 'stats'>[]): StatGateHolder[] {
  const gated = (stats: readonly Stat[] | undefined) => (stats ?? []).filter(hasEnabledGate);
  const global = gated(worldStats);
  return [
    ...(global.length ? [{ ownerId: null, stats: global }] : []),
    ...entities.flatMap((e) => { const stats = gated(e.stats); return stats.length ? [{ ownerId: e.id, stats }] : []; }),
  ];
}

/** Each holder's stats whose Enabled gate fails under `gate`, read in one pass: a stat Condition reads another
 *  stat by its value whatever that stat's own gate says. */
export function offStatsOf(holders: readonly StatGateHolder[], gate: GateInput): StatGatesOff {
  let global: ReadonlySet<string> = NONE;
  const owners: Record<string, ReadonlySet<string>> = {};
  for (const { ownerId, stats } of holders) {
    const off = new Set(stats.filter((s) => !statGateHolds(gate, ownerId, s.enabledWhen)).map((s) => s.id));
    if (!off.size) continue;
    if (ownerId === null) global = off;
    else owners[ownerId] = off;
  }
  return global.size || Object.keys(owners).length ? { global, owners } : NO_STATS;
}

/** Whether an authoring lens, which knows its picks, persona, Option values, starting items and start time and
 *  weather, answers the Condition. An empty Opening list never holds whatever the lens knows. */
const lensAnswers = (c: Condition): boolean => {
  switch (c.kind) {
    case 'trait': case 'group': case 'option': case 'playingAs': case 'item': case 'time': case 'weather': return true;
    case 'opening': return !c.openings.length;
    default: return false;
  }
};

/** `offStatsOf` for an authoring lens: a Condition it can't answer holds, so a Requirement left with none holds. */
export function lensStatsOff(holders: readonly StatGateHolder[], gate: GateInput): StatGatesOff {
  const answered = holders.map(({ ownerId, stats }) => ({
    ownerId,
    stats: stats.map((stat) => {
      const requirements = stat.enabledWhen?.map((requirement) => ({ ...requirement, all: requirement.all.filter(lensAnswers) }));
      return { id: stat.id, enabledWhen: requirements?.some((requirement) => !requirement.all.length) ? undefined : requirements };
    }),
  }));
  return offStatsOf(answered, gate);
}

/** The Routine pick under `gate`: a blank owner reads the entity (Q7). */
export const gatePick = (gate: GateInput): RoutinePick => (entity) =>
  applyingRoutine(entity, (requirements) => entityGateHolds(gate, entity.id, requirements))?.id ?? null;

/** Each gated entity's applying Routine under `gate`: a blank owner reads the entity (Q7). */
export function routinePicks(entities: readonly Pick<Entity, 'id' | 'routines'>[], gate: GateInput): Map<string, string | null> {
  const picks = new Map<string, string | null>();
  const pick = gatePick(gate);
  for (const entity of entities) {
    if (hasRoutineGate(entity)) picks.set(entity.id, pick(entity));
  }
  return picks;
}

/** Every Enabled, Lock and Routine gate in the world, evaluated in one pass against `state.gate` (Q47). */
export function evaluateGates(source: InPlaySource, state: InPlayState): GateVerdicts {
  const { gate } = state;
  if (!gate) return ALL_OPEN;
  const off = new Set<string>();
  const all = [...source.entities, ...source.others ?? []];
  // The Custom Persona entity is played too unless a world entity is (blueprints Q40), and the played never turn off.
  const playsWorldEntity = source.entities.some((e) => e.id === state.playedEntityId && !e.customPersona);
  const played = (entity: Entity) => entity.id === state.playedEntityId || (!playsWorldEntity && !!entity.customPersona);
  for (const entity of all) {
    if (!hasEnabledGate(entity) || played(entity)) continue;
    if (!entityGateHolds(gate, entity.id, entity.enabledWhen)) off.add(entity.id);
  }
  const offPlaces = offLocations(source, gate, state.playerAt);
  const stranded = offPlaces.size ? strandedEntities(source, offPlaces, off, state.playedEntityId) : NONE;
  const lockRoots = lockRootsOf(source, gate);
  const routineIds = routinePicks(all, gate);
  const offStats = source.statHolders?.length ? offStatsOf(source.statHolders, gate) : NO_STATS;
  if (!off.size && !offPlaces.size && !lockRoots.size && !routineIds.size && offStats === NO_STATS) return ALL_OPEN;
  const locked = lockRoots.size ? withSubtrees(new Set(lockRoots.keys()), source.locations) : NONE;
  return {
    offEntityIds: off, offLocationIds: offPlaces, lockedLocationIds: locked, lockRoots, strandedEntityIds: stranded,
    routineIds: routineIds.size > 0 ? routineIds : NO_ROUTINES, offStats,
  };
}

/** Whether the two lock-root maps hold the same ids with the same lines. */
const sameLockRoots = (a: ReadonlyMap<string, GateState>, b: ReadonlyMap<string, GateState>) =>
  a.size === b.size && [...a].every(([id, gate]) => b.has(id) && JSON.stringify(b.get(id)) === JSON.stringify(gate));

/** Whether the two sets hold the same ids. */
const sameIds = (x: ReadonlySet<string>, y: ReadonlySet<string>) => x.size === y.size && [...x].every((id) => y.has(id));

/** Whether the two maps switch off the same stats for the same holders. */
function sameOffStats(a: StatGatesOff, b: StatGatesOff): boolean {
  const ids = new Set([...Object.keys(a.owners), ...Object.keys(b.owners)]);
  return sameIds(a.global, b.global) && [...ids].every((id) => sameIds(a.owners[id] ?? NONE, b.owners[id] ?? NONE));
}

/** Whether the two verdicts switch off, lock and strand the same ids and pick the same Routines. */
export function sameVerdicts(a: GateVerdicts, b: GateVerdicts): boolean {
  const sameRoutines = a.routineIds.size === b.routineIds.size
    && [...a.routineIds].every(([id, routine]) => b.routineIds.has(id) && b.routineIds.get(id) === routine);
  return sameIds(a.offEntityIds, b.offEntityIds) && sameIds(a.offLocationIds, b.offLocationIds)
    && sameIds(a.lockedLocationIds, b.lockedLocationIds) && sameIds(a.strandedEntityIds, b.strandedEntityIds)
    && sameLockRoots(a.lockRoots, b.lockRoots) && sameRoutines && sameOffStats(a.offStats, b.offStats);
}

/** Who holds a stat, as its Enabled gate reads a Condition with no owner: the player, the entity, or a Blueprint's. */
export type StatHolder = { kind: 'player' } | { kind: 'entity'; id: string } | { kind: 'blueprint' };

/** Whether every Condition of a stat's Enabled gate reads only that stat on its holder: a blank owner, or the
 *  holder named. Such a gate can never reopen once it fails, since an off stat pauses. */
export function statSelfLocked(statId: string, holder: StatHolder, requirements: readonly Requirement[] | undefined): boolean {
  const all = conditionsOf(requirements);
  if (!all.length) return false;
  const namesHolder = (owner: ConditionOwner) =>
    (holder.kind === 'player' ? owner.kind === 'you' : holder.kind === 'entity' && owner.kind === 'entity' && owner.id === holder.id);
  return all.every((condition) => condition.kind === 'stat' && condition.id === statId && (!condition.owner || namesHolder(condition.owner)));
}

/** The ids a Condition reads as the entity's own: its traits and groups, linked ones under their original's id,
 *  and `stats`, its resolved stats. */
export const ownGateIds = (entity: Pick<Entity, 'traits' | 'traitGroups' | 'traitLinks'>, stats: readonly { id: string }[]) => {
  const linked = (kind: 'trait' | 'group') => (entity.traitLinks ?? []).filter((l) => l.kind === kind).map((l) => l.originalId);
  return {
    traitIds: new Set([...(entity.traits ?? []).map((t) => t.id), ...linked('trait')]),
    groupIds: new Set([...(entity.traitGroups ?? []).map((g) => g.id), ...linked('group')]),
    statIds: new Set(stats.map((s) => s.id)),
  };
};

/**
 * Whether every Condition of the gate reads the entity itself: its own stats, traits or groups (Q48). Such a gate
 * can never reopen once it fails, since an off entity's state pauses. `own` holds the entity's own trait, group
 * and stat ids.
 */
export function selfLocked(
  entityId: string, requirements: readonly Requirement[] | undefined,
  own: { traitIds: ReadonlySet<string>; groupIds: ReadonlySet<string>; statIds: ReadonlySet<string> },
): boolean {
  const all = conditionsOf(requirements);
  if (!all.length) return false;
  return all.every((condition) => {
    if (condition.kind !== 'trait' && condition.kind !== 'group' && condition.kind !== 'stat') return false;
    const owner = condition.owner;
    if (owner && !(owner.kind === 'entity' && owner.id === entityId)) return false;
    if (condition.kind === 'stat') return own.statIds.has(condition.id);
    return (condition.kind === 'trait' ? own.traitIds : own.groupIds).has(condition.id);
  });
}
