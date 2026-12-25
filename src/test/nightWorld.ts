// A world that starts at night: one entity the night moves, and one whose night place is off.
import { harborWorld } from '@/test/harborWorld';
import { oneRoutine } from '@/test/routines';
import type { Entity, GameLocation, ScheduleRow, World } from '@/types';

export const NIGHT_LOCATIONS: GameLocation[] = [
  { id: 'harbor', name: 'Harbor', isStarting: true },
  { id: 'loft', name: 'Loft' },
  { id: 'cellar', name: 'Cellar', enabledWhen: [{ all: [{ kind: 'trait', id: 'key' }] }] },
];

const atNight = (place: string): ScheduleRow =>
  ({ id: 'late', time: { start: 18 * 60, end: 6 * 60 }, action: { kind: 'stay', place } });
const goes = (id: string, name: string, place: string): Entity => ({
  id, name, kind: 'unique',
  routines: oneRoutine([{ id: `${id}-start`, place: 'harbor', weight: 1, schedule: [atNight(place)] }], 'anywhere'),
});

export const NIGHT_CAST: Entity[] = [goes('owl', 'Owl', 'loft'), goes('hider', 'Hider', 'cellar')];

export const NIGHT_WORLD = {
  ...harborWorld({ stats: [{ id: 's', name: 'S', type: 'number', description: '', min: 0, max: 100, value: 0, regen: 0, descriptors: [] }] }),
  traits: [{ id: 'key', name: 'key', modifiers: [] }],
  entities: NIGHT_CAST,
  locations: NIGHT_LOCATIONS,
  connections: ['loft', 'cellar'].map((to) => ({ id: to, a: 'harbor', b: to, aToB: {}, bToA: {} })),
  worldOverview: { ...harborWorld().worldOverview, defaultTime: 'night' },
} satisfies World;
