/** Oldtown, and the Lane inside it, are in the world while the global Veil stat is 1 or more. */
import { harborWorld } from '@/test/harborWorld';
import { oneRoutine } from '@/test/routines';
import type { Entity, GameLocation, PlayerStat, World } from '@/types';

const stat = (id: string, name: string, over: Partial<PlayerStat> = {}): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 0, regen: 0, descriptors: [], ...over });
const veilUp = [{ all: [{ kind: 'stat' as const, id: 'veil', operator: '>=' as const, value: 1, unit: 'raw' as const }] }];

export const HARBOR: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true };
export const OLDTOWN: GameLocation = { id: 'oldtown', name: 'Oldtown', enabledWhen: veilUp };
export const LANE: GameLocation = { id: 'lane', name: 'Lanternlane', parentId: 'oldtown' };
const mira: Entity = { id: 'mira', name: 'Mira', kind: 'unique', knownIn: ['harbor'],
  routines: oneRoutine([{ id: 'home', place: 'harbor', weight: 1, schedule: [] }]) };
const pell: Entity = {
  id: 'pell', name: 'Pell', kind: 'unique', knownIn: ['harbor', 'lane'],
  routines: oneRoutine([{ id: 'stall', place: 'lane', weight: 1, schedule: [] }]),
  stats: [
    stat('count', 'Count', { scripts: [{ id: 'tick', timing: 'after', code: 'self.value += 1;' }] }),
    stat('energy', 'Energy', { regen: 5 }),
  ] as Entity['stats'],
};
export const world = (veil: number, locations: GameLocation[] = [HARBOR, OLDTOWN, LANE]): World => ({
  ...harborWorld({
    stats: [stat('veil', 'Veil', { value: veil }), stat('so', 'ProbeA'), stat('sl', 'ProbeB'), stat('sp', 'ProbeC')],
    entities: [mira, pell],
  }),
  locations,
  connections: [{ id: 'quay', a: 'harbor', b: 'lane', aToB: {}, bToA: {} }],
  scripts: [{
    id: 'who', timing: 'after',
    code: 'if (locations.Oldtown.name === "Oldtown") stats.ProbeA.value = 1; if (locations.Lanternlane.name === "Lanternlane") stats.ProbeB.value = 1; if (entities.Pell.name === "Pell") stats.ProbeC.value = 1;',
  }],
} as World);

// Oldtown is the only starting location; with it off the game opens at the first on location in tree order.
export const oldtownStart = (veil: number) => world(veil, [{ ...OLDTOWN, isStarting: true }, LANE, { ...HARBOR, isStarting: false }]);
