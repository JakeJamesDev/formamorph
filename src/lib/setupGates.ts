// Setup Gates: what every gate reads before turn one, for one world and one setup.

import type {
  Body, Connection, Entity, GameLocation, Item, PersonaRef, Placement, Slot, Stat, StatGroup, Trait, TraitGroup, WorldOption,
  WorldOptionValues, WorldOverview,
} from '@/types';
import type { OpeningKey } from './drawnOpening';
import { ungatedPick, type RoutinePick } from './entityKind';
import { gatePick, hasRoutineGate, statGateHolders, worldHasGates } from './inPlayGates';
import { playedEntityIdOf, resolveInPlayWorld, type InPlayWorld } from './inPlayWorld';
import { startingInstances } from './inventory';
import { startRead } from './openings';
import { resolveOwners } from './owners';
import { setupStatsOf } from './setupGateStats';
import { NO_ACTIVE, settleDefaults, type GateActive, type GateInput } from './traitGates';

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

/** The answers for one world and one setup. Absent `picks`, every scope holds its default picks. */
export interface SetupGates {
  gate: (picks?: GateActive) => GateInput;
  defaultPicks: () => GateActive;
  inPlay: (picks?: GateActive) => InPlayWorld;
  /** The ids of the locations a new game may open in: on and unlocked. */
  openStartIds: (picks?: GateActive) => Set<string>;
  routinePick: (picks?: GateActive) => RoutinePick;
  /** `targets` under this setup: for a caller that judges other trees than the ones the game offers. */
  over: (targets: Omit<GateInput, 'active'>) => Omit<GateInput, 'active'>;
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

function answersFor(world: SetupWorld, { persona, optionValues, library, opening }: Setup): SetupGates {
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
    const statsOf = setupStatsOf(
      { ...world, overview: world.worldOverview }, persona, library, optionValues, { items: [...world.items], itemInstances },
    );
    return { statsOf, stats: statsOf(NO_ACTIVE), itemInstances };
  })());
  const facts = () => ({
    ...startRead(null, world.worldOverview),
    worldOptions: [...world.options],
    ...(optionValues ? { optionValues } : {}),
  });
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
  return {
    gate,
    over,
    defaultPicks,
    inPlay,
    openStartIds: (picks) => {
      const { locations, canEnter } = inPlay(picks);
      return new Set(locations.filter((l) => canEnter(null, l.id)).map((l) => l.id));
    },
    routinePick: (picks) => (world.entities.some(hasRoutineGate) ? gatePick(gate(picks)) : ungatedPick),
  };
}
