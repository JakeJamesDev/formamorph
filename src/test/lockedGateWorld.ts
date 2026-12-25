/** Oldtown, and the Lane inside it, stay locked until the Gate Open Option is on. */
import { harborWorld } from '@/test/harborWorld';
import { oneRoutine } from '@/test/routines';
import type { Entity, GameLocation, World, WorldOption } from '@/types';

const GATE: WorldOption = { id: 'gate', name: 'Gate Open', type: 'boolean', shownToPlayer: true, midGame: false, default: false };
const gateOpen = [{ all: [{ kind: 'option' as const, id: 'gate' }] }];

const HARBOR: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true };
const OLDTOWN: GameLocation = { id: 'oldtown', name: 'Oldtown', unlockedWhen: gateOpen, lockedText: 'The gate is barred' };
const LANE: GameLocation = { id: 'lane', name: 'Lanternlane', parentId: 'oldtown' };
const pell: Entity = {
  id: 'pell', name: 'Pell', kind: 'unique', knownIn: ['harbor', 'lane'],
  routines: oneRoutine([{ id: 'stall', place: 'lane', weight: 1, schedule: [] }]),
};
export const world = (
  { open = false, scripts = [] as { id: string; timing: string; code: string }[], locations = [HARBOR, OLDTOWN, LANE] } = {},
): World => ({
  ...harborWorld({ entities: [pell] }),
  locations,
  connections: [{ id: 'quay', a: 'harbor', b: 'lane', aToB: {}, bToA: {} }],
  options: [{ ...GATE, default: open }],
  scripts,
} as World);

export const oldtownStart = (open: boolean) =>
  world({ open, locations: [{ ...OLDTOWN, isStarting: true }, LANE, { ...HARBOR, isStarting: false }] });
