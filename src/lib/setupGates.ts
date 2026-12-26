// Setup Gates: what every gate reads before turn one, for one world and one setup.

import type {
  Body, Connection, Entity, GameLocation, Item, ItemInstance, PersonaRef, Placement, Slot, Stat, StatGroup, Trait, TraitGroup, WorldOption,
  WorldOptionValues, WorldOverview,
} from '@/types';
import { ancestors, parentLookup } from './ancestors';
import type { OpeningKey } from './drawnOpening';
import { ungatedPick, type RoutinePick } from './entityKind';
import { gatePick, hasRoutineGate, offStatsOf, statGateHolders, worldHasGates } from './inPlayGates';
import { playedEntityIdOf, resolveInPlayWorld, type InPlayWorld } from './inPlayWorld';
import { startingInstances } from './inventory';
import { startMinute, startRead } from './openings';
import { seedEntityStats } from './entityStatSeed';
import { inPlayOwners } from './ownedTraitsInPlay';
import { playStatWorld } from './statLinks';
import { inAuthoredOrder, traitOrderIndex } from './traitEffects';
import { gateStatsOf, heldGlobalTraits, startingTraitState, traitGateInput, type TraitWorld } from './traitRuntime';
import { resolveOwners } from './owners';
import type { SampleStart } from './entityPlaces';
import { locationRuleStates } from './imageVisibility';
import { NO_ACTIVE, settleDefaults, type GateActive, type GateInput, type GateStats, type RequirementState } from './traitGates';

/** The world as setup gates read it. Every key is required, so a caller cannot leave one out. */
export interface SetupWorld {
  worldOverview: WorldOverview | null | undefined;
  entities: readonly Entity[];
  locations: readonly GameLocation[];
  connections: readonly Connection[];
  traits: readonly Trait[];
  traitGroups: readonly TraitGroup[];
  stats: readonly Stat[];
  statGroups: readonly StatGroup[];
  items: readonly Item[];
  placements: readonly Placement[];
  slots: readonly Slot[];
  bodies: readonly Body[];
  options: readonly WorldOption[];
}

/** A world that leaves out the lists it holds nothing in. A caller's type must still declare every key. */
export type SetupWorldSource = Partial<SetupWorld>;

const shared = new WeakMap<SetupWorldSource, SetupWorld>();

/** `source` in the shape Setup Gates reads, one object per source so its answers are kept. */
export function setupWorldOf<S extends SetupWorldSource>(source: S & (keyof SetupWorld extends keyof S ? unknown : never)): SetupWorld {
  let world = shared.get(source);
  if (!world) {
    shared.set(source, world = {
      worldOverview: source.worldOverview, entities: source.entities ?? [], locations: source.locations ?? [],
      connections: source.connections ?? [], traits: source.traits ?? [], traitGroups: source.traitGroups ?? [],
      stats: source.stats ?? [], statGroups: source.statGroups ?? [], items: source.items ?? [],
      placements: source.placements ?? [], slots: source.slots ?? [], bodies: source.bodies ?? [], options: source.options ?? [],
    });
  }
  return world;
}

/** What a reader with no playthrough places the cast with: the Routine pick, the start hour and the off locations. */
export interface StartSample {
  pick: RoutinePick;
  at: SampleStart;
}

/** What the player, or the Test Bench, set up. */
export interface Setup {
  persona: PersonaRef;
  /** Absent values hold each Option's default. */
  optionValues: WorldOptionValues | undefined;
  /** The library persona and the added library characters. */
  library: readonly Entity[];
  /** The Test Bench's Opening pick, which an Opening Condition reads. */
  opening: OpeningKey | null;
}

/** The gate that keeps a new game out of a location: the location that carries it, which can be a parent, and its failed Requirements. */
export interface ClosedStart {
  locationId: string;
  requirements: RequirementState[];
}

/** The answers for one world and one setup. Absent `picks`, every scope holds its default picks. */
export interface SetupGates {
  gate: (picks?: GateActive) => GateInput;
  defaultPicks: () => GateActive;
  inPlay: (picks?: GateActive) => InPlayWorld;
  /** The ids of the locations a new game may open in: on and unlocked. */
  openStartIds: (picks?: GateActive) => Set<string>;
  routinePick: (picks?: GateActive) => RoutinePick;
  /** Why a new game may not open in the location, null when it may. An Enabled gate comes before a Lock gate, and
   *  the location's own before its parents'. */
  closedStart: (locationId: string, picks?: GateActive) => ClosedStart | null;
  /** `targets` under this setup: for a caller that judges other trees than the ones the game offers. */
  over: (targets: Omit<GateInput, 'active'>) => Omit<GateInput, 'active'>;
  sample: (picks?: GateActive) => StartSample;
}

/** Setups a world keeps; an older one rebuilds when asked again. */
const KEPT_SETUPS = 8;
const kept = new WeakMap<SetupWorld, Map<string, SetupGates>>();

// A library character counts by object, so a changed copy under the same id gets a new answer.
const objectIds = new WeakMap<Entity, number>();
let nextObjectId = 0;
const objectId = (entity: Entity): number => {
  const known = objectIds.get(entity);
  if (known !== undefined) return known;
  objectIds.set(entity, ++nextObjectId);
  return nextObjectId;
};

export function setupGates(world: SetupWorld, setup: Setup): SetupGates {
  const setups = kept.get(world) ?? new Map<string, SetupGates>();
  kept.set(world, setups);
  const key = JSON.stringify([setup.persona, setup.optionValues ?? null, setup.opening, setup.library.map(objectId)]);
  const hit = setups.get(key);
  if (hit) return hit;
  const made = answersFor(world, setup);
  const oldest = setups.size >= KEPT_SETUPS ? setups.keys().next().value : undefined;
  if (oldest !== undefined) setups.delete(oldest);
  setups.set(key, made);
  return made;
}

/** The time, weather and Options a new game starts with, before any Drawn Opening. */
const startFacts = (world: SetupWorld, optionValues: WorldOptionValues | undefined) => ({
  ...startRead(null, world.worldOverview),
  options: [...world.options],
  ...(optionValues && { optionValues }),
});

/** What a new game's first settle reads. The caller gives the starting Item Instances, so no answer is kept. */
export function setupTraitWorld(
  world: SetupWorld, { persona, optionValues, library, opening }: Setup, itemInstances: readonly ItemInstance[],
): TraitWorld {
  const owners = { traits: [...world.traits], traitGroups: [...world.traitGroups], entities: [...world.entities] };
  return {
    traits: owners.traits, groups: owners.traitGroups, entities: owners.entities, persona,
    ...inPlayOwners(owners, persona, library),
    items: [...world.items], itemInstances,
    ...startFacts(world, optionValues),
    ...(opening && { opening }),
  };
}

const signature = (active: GateActive): string =>
  JSON.stringify([[...active.global].sort(), Object.entries(active.owners).map(([id, ids]) => [id, [...ids].sort()]).sort()]);

/**
 * The stats a new game under `persona` starts with for each set of picks: the Option values' starting rows, the
 * global picks in authored order, then each owner's picks, through the opening's own steps, each stat clamped
 * by the bounds the same picks set. The gates inside these stats read `itemInstances`.
 */
function setupStatsOf(
  world: SetupWorld, { persona, optionValues, library }: Setup, itemInstances: readonly ItemInstance[],
): NonNullable<GateInput['statsOf']> {
  const resolved = playStatWorld({
    stats: [...world.stats], statGroups: [...world.statGroups], entities: [...world.entities, ...library],
  });
  const entities = resolved.entities.slice(0, world.entities.length);
  const cast = resolved.entities.slice(world.entities.length);
  const traitWorld = setupTraitWorld({ ...world, entities }, { persona, optionValues, library: cast, opening: null }, itemInstances);
  const { traits, groups: traitGroups } = traitWorld;
  const entityStats = seedEntityStats(resolved.entities);
  const order = traitOrderIndex(traits, traitGroups);
  const cache = new Map<string, GateStats>();
  return (active) => {
    const key = signature(active);
    const hit = cache.get(key);
    if (hit) return hit;
    const chosen = new Set(active.global);
    const held = inAuthoredOrder(heldGlobalTraits(traits.filter((t) => chosen.has(t.id)), traitWorld), order);
    const owned = Object.fromEntries(Object.entries(active.owners).map(([id, ids]) => [id, [...ids]]));
    const { state } = startingTraitState(resolved.stats, held, traitWorld, owned, entityStats);
    // A stat whose Enabled gate fails at the start reads as inert, as at the opening.
    const statGatesOff = offStatsOf(statGateHolders(resolved.stats, resolved.entities), traitGateInput(state, traitWorld));
    const stats = gateStatsOf(state, { ...traitWorld, statGatesOff });
    cache.set(key, stats);
    return stats;
  };
}

function answersFor(world: SetupWorld, setup: Setup): SetupGates {
  const { persona, optionValues, library, opening } = setup;
  const entities = [...world.entities, ...library];
  const owned = resolveOwners(world, persona, library).gate;
  const requiring = (traits: readonly Trait[]) => traits.some((t) => t.requires?.length);
  // With no gate to read them, the stats and the starting items are never built.
  const gated = worldHasGates(entities, world.locations)
    || statGateHolders(world.stats, entities).length > 0
    || [world.traits, owned.global.traits, ...(owned.owners ?? []).map((o) => o.traits)].some(requiring);

  let built: Pick<GateInput, 'statsOf' | 'stats' | 'itemInstances'> | undefined;
  const reads = () => (built ??= (() => {
    let seeded = 0;
    const itemInstances = startingInstances({ ...world, entities, optionValues }, persona, () => `seed-${seeded++}`);
    const statsOf = setupStatsOf(world, setup, itemInstances);
    return { statsOf, stats: statsOf(NO_ACTIVE), itemInstances };
  })());
  const facts = () => {
    const { options, ...start } = startFacts(world, optionValues);
    return { ...start, worldOptions: options };
  };
  let base: Omit<GateInput, 'active'> | undefined;
  const readBase = () => (base ??= {
    ...owned,
    entities,
    ...facts(),
    ...(opening ? { opening } : {}),
    ...(gated ? reads() : {}),
  });
  // Other trees can gate what the game's own do not, so the stats and items are always built here.
  const over = (targets: Omit<GateInput, 'active'>) => ({ ...targets, persona: owned.persona, ...facts(), opening, ...reads() });

  let defaults: GateActive | undefined;
  const defaultPicks = () => (defaults ??= settleDefaults(readBase()).active);
  const gate = (picks?: GateActive): GateInput => {
    const read = readBase();
    const active = picks ?? defaultPicks();
    return { ...read, active, ...(read.statsOf ? { stats: read.statsOf(active) } : {}) };
  };
  const inPlay = (picks?: GateActive) => resolveInPlayWorld({ ...world, others: library }, {
    playedEntityId: playedEntityIdOf(persona, world.entities),
    gate: worldHasGates(entities, world.locations) ? gate(picks) : undefined,
  });
  const routinePick = (picks?: GateActive) => (world.entities.some(hasRoutineGate) ? gatePick(gate(picks)) : ungatedPick);
  const closedStart = (locationId: string, picks?: GateActive): ClosedStart | null => {
    const byId = new Map(world.locations.map((l) => [l.id, l]));
    const chain = [locationId, ...ancestors(locationId, parentLookup(world.locations, (l) => l.parentId))];
    for (const key of ['enabledWhen', 'unlockedWhen'] as const) {
      for (const id of chain) {
        const authored = byId.get(id)?.[key];
        if (!authored?.length) continue;
        const requirements = locationRuleStates(gate(picks), authored, 'ui');
        if (!requirements.some((requirement) => requirement.holds)) return { locationId: id, requirements };
      }
    }
    return null;
  };
  return {
    gate,
    closedStart,
    over,
    defaultPicks,
    inPlay,
    openStartIds: (picks) => {
      const { locations, canEnter } = inPlay(picks);
      return new Set(locations.filter((l) => canEnter(null, l.id)).map((l) => l.id));
    },
    routinePick,
    sample: (picks) => {
      const { isLocationOn } = inPlay(picks);
      return {
        pick: routinePick(picks),
        at: {
          now: startMinute(null, world.worldOverview),
          offLocationIds: new Set(world.locations.filter((l) => !isLocationOn(l.id)).map((l) => l.id)),
        },
      };
    },
  };
}
