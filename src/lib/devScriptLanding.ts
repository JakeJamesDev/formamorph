// DEV only: the `scriptLandingMany` fixture, a generated many-runs world shaped like Fantasy Futanari, never a copy
// of it. `e2e/perf/script-landing-chain.spec.ts` measures the Script Chain on it.

import type { Entity, Script, Stat, StatGroup, StatLink, World } from '@/types';

export interface ManyRunsShape {
  /** Owners that link the After the AI Blueprint stat. */
  owners: number;
  /** The first Owners also link the Before the AI Blueprint stat. */
  beforeOwners: number;
  beforeScripts: number;
  afterScripts: number;
  /** Loop turns each Script runs; sets the evaluation time per run. */
  workIterations: number;
  /** World stats with no Script; every program carries each one's data, so they set its size. */
  fillerStats: number;
}

/** 21 runs on send (2 Before Scripts on 10 Owners, plus a world Script) and 52 at the landing (3 After Scripts on 17 Owners, plus a world Script). */
export const FANTASY_FUTANARI_SHAPE: ManyRunsShape = {
  owners: 17, beforeOwners: 10, beforeScripts: 2, afterScripts: 3, workIterations: 30_000, fillerStats: 34,
};

const BLUEPRINTS_ID = 'dev-many-blueprints';
const BEFORE_STAT_ID = 'dev-many-bp-before';
const AFTER_STAT_ID = 'dev-many-bp-after';

// A fixed loop and a small write; no `Math.random`, so every run costs the same.
const workCode = (iterations: number) => [
  'let acc = 0;',
  `for (let i = 0; i < ${iterations}; i += 1) acc += i % 7;`,
  'return self.value + (acc % 2);',
].join('\n');

const scriptsOf = (timing: 'before' | 'after', count: number, iterations: number, prefix: string): Script[] =>
  Array.from({ length: count }, (_, i) => ({ id: `${prefix}-${i}`, name: `${prefix} ${i + 1}`, timing, code: workCode(iterations) }));

const stat = (id: string, name: string, scripts: Script[]): Stat => ({
  id, name, type: 'number', description: '', min: 0, max: 1_000_000, value: 0, regen: 0, descriptors: [], groupId: BLUEPRINTS_ID, scripts,
});

const link = (ownerId: string, originalId: string, name: string): StatLink => ({
  id: `${ownerId}-${originalId}`, originalId, kind: 'stat', originalName: name, groupId: null, order: 0,
});

/** `base` with the many-runs Blueprint stats, the Owners that link them, and the world Scripts. */
export function devScriptLandingWorld(base: World, placeId: string, shape: ManyRunsShape = FANTASY_FUTANARI_SHAPE): World {
  const owners: Entity[] = Array.from({ length: shape.owners }, (_, i) => ({
    id: `dev-many-owner-${i}`, name: `Owner ${i + 1}`, inGameDescription: '', detailedDescription: '', type: '', image: null, sound: null, model: null,
    locations: [placeId],
    statLinks: [
      ...(i < shape.beforeOwners ? [link(`dev-many-owner-${i}`, BEFORE_STAT_ID, 'Pulse')] : []),
      link(`dev-many-owner-${i}`, AFTER_STAT_ID, 'Echo'),
    ],
    // The fixture sets only the fields a run reads; `Entity` asks for more.
  } as unknown as Entity));
  const groups: StatGroup[] = [...(base.statGroups ?? []), { id: BLUEPRINTS_ID, name: 'Blueprints', parentId: null, system: 'blueprints' }];
  const fillers = Array.from({ length: shape.fillerStats }, (_, i): Stat => ({ ...stat(`dev-many-filler-${i}`, `Filler ${i + 1}`, []), groupId: null }));
  return {
    ...base,
    stats: [
      ...base.stats,
      stat(BEFORE_STAT_ID, 'Pulse', scriptsOf('before', shape.beforeScripts, shape.workIterations, 'Pulse')),
      stat(AFTER_STAT_ID, 'Echo', scriptsOf('after', shape.afterScripts, shape.workIterations, 'Echo')),
      ...fillers,
    ],
    statGroups: groups,
    entities: [...owners, ...base.entities],
    scripts: [
      ...(base.scripts ?? []),
      ...scriptsOf('before', 1, shape.workIterations, 'World before'),
      ...scriptsOf('after', 1, shape.workIterations, 'World after'),
    ],
  };
}
