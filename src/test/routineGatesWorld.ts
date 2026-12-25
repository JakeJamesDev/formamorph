/** Pell lights the Harbor lanterns while the world holds Lanterns Lit, a setup pick, and otherwise keeps to Lanternlane. */
import { harborWorld } from '@/test/harborWorld';
import type { Connection, Entity, EntityRoutine, GameLocation, PlayerStat, Trait, World } from '@/types';

const stat = (id: string, name: string, over: Partial<PlayerStat> = {}): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 0, regen: 0, descriptors: [], ...over });

export const HARBOR: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true };
export const LANE: GameLocation = { id: 'lane', name: 'Lanternlane' };
export const QUAY: Connection = { id: 'quay', a: 'harbor', b: 'lane', aToB: {}, bToA: {} };
const LIT: Trait = { id: 'lit', name: 'Lanterns Lit', modifiers: [] };

const stayAt = (id: string, name: string, place: string, gated: boolean): EntityRoutine => ({
  id, name, starts: [{ id: `${id}-start`, place, weight: 1, schedule: [{ id: `${id}-row`, time: 'allDay', action: { kind: 'stay', place } }] }],
  ...(gated && { requires: [{ all: [{ kind: 'trait', id: 'lit' }] }] }),
});
const pell = (routines: EntityRoutine[]): Entity => ({
  id: 'pell', name: 'Pell', kind: 'unique', knownIn: ['harbor'], aiDescription: 'A lamplighter.', routines,
  stats: [
    stat('count', 'Count', { scripts: [{ id: 'tick', timing: 'after', code: 'self.value += 1;' }] }),
    stat('energy', 'Energy', { regen: 5 }),
  ] as Entity['stats'],
});
export const LIGHTS = stayAt('lights', 'Lights', 'harbor', true);
export const DARK = stayAt('dark', 'Dark', 'lane', false);
export const world = (routines: EntityRoutine[]): World => ({
  ...harborWorld({ stats: [stat('seen', 'ProbeA')], entities: [pell(routines)] }),
  locations: [HARBOR, LANE],
  connections: [QUAY],
  traits: [LIT],
  scripts: [{ id: 'who', timing: 'after', code: 'if (entities.Pell.name === "Pell") stats.ProbeA.value = 1;' }],
} as World);
