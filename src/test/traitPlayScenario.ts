// One fixed run of a world's traits: the default picks, every trait switched off and on again by code, then regen
// turns. The engine comes in as an argument, so the same run can read an older engine's numbers.

import type { Entity, PersonaRef, PlayerStat, Stat, Trait, TraitGroup, World } from '@/types';
import type { CodeTraitSwitch, TraitRuntimeState, TraitWorld } from '@/lib/traitRuntime';
import type { OwnerWorld } from '@/lib/owners';
import type { OwnedTraitPicks } from '@/types';

/** The engine calls the run makes. */
export interface TraitPlayEngine {
  migrateWorld: (raw: unknown) => World;
  inPlayOwners: (world: OwnerWorld, persona: PersonaRef) => Pick<TraitWorld, 'entities' | 'global' | 'owners'>;
  seedEntityStats: (entities: readonly Pick<Entity, 'id' | 'stats'>[]) => Record<string, PlayerStat[]>;
  startingTraitState: (
    authored: readonly Stat[], chosen: readonly Trait[], world: TraitWorld, owned?: OwnedTraitPicks, entityStats?: Record<string, PlayerStat[]>,
  ) => { state: TraitRuntimeState };
  applyCodeTraitSwitches: (state: TraitRuntimeState, switches: readonly CodeTraitSwitch[], world: TraitWorld) => { state: TraitRuntimeState };
  applyRegen: (stats: readonly PlayerStat[], hours: number, enabled: Readonly<Record<string, boolean>>) => { stats: PlayerStat[] };
}

/** Each stat as `[id, value, min, max, regen]`. */
type StatLine = [string, number, number, number, number];

/** The global stats and each entity's, after one step. */
export interface TraitPlayStep {
  step: string;
  stats: StatLine[];
  entities: Record<string, StatLine[]>;
}

const lines = (stats: readonly PlayerStat[]): StatLine[] => stats.map((s) => [s.id, s.value, s.min, s.max, s.regen ?? 0]);

/** The steps of the run on `raw`, a world file's JSON. */
export function traitPlay(engine: TraitPlayEngine, raw: unknown): TraitPlayStep[] {
  const world = engine.migrateWorld(structuredClone(raw));
  const persona: PersonaRef = { source: 'none' };
  const groups: TraitGroup[] = world.traitGroups ?? [];
  const tw: TraitWorld = {
    traits: world.traits, groups, persona, entities: world.entities, ...engine.inPlayOwners({ traits: world.traits, traitGroups: groups, entities: world.entities }, persona),
  } as TraitWorld;
  const owned: OwnedTraitPicks = Object.fromEntries((tw.owners ?? []).map((owner) => [owner.id, owner.traits.filter((t) => t.isDefault).map((t) => t.id)]));
  let state = engine.startingTraitState(
    world.stats, world.traits.filter((t) => t.isDefault), tw, owned, engine.seedEntityStats(world.entities),
  ).state;
  const steps: TraitPlayStep[] = [];
  const record = (step: string) => steps.push({
    step, stats: lines(state.stats), entities: Object.fromEntries(Object.entries(state.entityStats ?? {}).map(([id, stats]) => [id, lines(stats)])),
  });
  record('start');
  const flip = (sw: CodeTraitSwitch) => {
    state = engine.applyCodeTraitSwitches(state, [sw], tw).state;
    record(`${sw.ownerId ?? 'global'}/${sw.traitId} ${sw.enabled ? 'on' : 'off'}`);
  };
  for (const trait of world.traits) {
    flip({ traitId: trait.id, enabled: false, by: 'run' });
    flip({ traitId: trait.id, enabled: true, by: 'run' });
  }
  for (const owner of tw.owners ?? []) {
    for (const trait of owner.traits) {
      flip({ traitId: trait.id, enabled: false, by: 'run', ownerId: owner.id });
      flip({ traitId: trait.id, enabled: true, by: 'run', ownerId: owner.id });
    }
  }
  for (let turn = 1; turn <= 3; turn += 1) {
    state = {
      ...state,
      stats: engine.applyRegen(state.stats, 1, {}).stats,
      entityStats: Object.fromEntries(Object.entries(state.entityStats ?? {}).map(([id, stats]) => [id, engine.applyRegen(stats, 1, {}).stats])),
    };
    record(`regen ${turn}`);
  }
  return steps;
}
