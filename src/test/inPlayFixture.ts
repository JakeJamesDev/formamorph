/** Harbor, Market and Cellar with one character beside the player and two a step away. */
import { harborWorld } from '@/test/harborWorld';
import { oneRoutine } from '@/test/routines';
import type { Entity, GameLocation, World } from '@/types';

const HARBOR = { id: 'harbor', name: 'Harbor', isStarting: true } as GameLocation;
const MARKET = { id: 'market', name: 'Market' } as GameLocation;
const CELLAR = { id: 'cellar', name: 'Cellar' } as GameLocation;
const unique = (id: string, name: string, at: string): Entity => ({
  // eslint-disable-next-line formamorph/no-raw-entity-places -- an authored fixture, written as a world file holds it
  id, name, kind: 'unique', locations: [at], knownIn: ['harbor'],
  routines: oneRoutine([{ id: `${id}-start`, place: at, weight: 1, schedule: [] }]),
});
// Mira stands here; Wren and Ghost one step away at the Market, both known at the Harbor.
export const mira = unique('mira', 'Mira', 'harbor');
export const wren = unique('wren', 'Wren', 'market');
export const ghost = unique('ghost', 'Ghost', 'market');
export const world: World = {
  ...harborWorld({ entities: [mira, wren, ghost] }),
  locations: [HARBOR, MARKET, CELLAR],
  connections: [
    { id: 'quay', a: 'harbor', b: 'market', aToB: {}, bToA: {} },
    { id: 'stair', a: 'harbor', b: 'cellar', aToB: {}, bToA: {} },
  ],
};

// The Cellar is the only starting location, so the pick falls back to the rest once it is off.
export const cellarStart: World = { ...world, locations: [{ ...CELLAR, isStarting: true }, { ...HARBOR, isStarting: false }] };
