import type { BodyPick } from '@/types';
import type { DiscoverWrite, WorldWrites } from './statCodeExecutor';

/** Story hours the turn's prompts and scripts read: `turnStart` plus every advance `writes` holds (Q45).
 *  Undefined when the turn has not advanced the clock. */
export function advancedClock(turnStart: number, writes: WorldWrites | undefined): number | undefined {
  return writes?.minutes === undefined ? undefined : turnStart + writes.minutes / 60;
}

/** `later` laid over `earlier`: the later move wins, the later weather wins, advances add, discoveries join once per name, a
 *  described one filling in a bare one, and memory lines, pins, named pins, diary lines, entity writes and memory entry writes
 *  join in order, as do inventory writes. */
export function mergeWorldWrites(earlier: WorldWrites | undefined, later: WorldWrites | undefined): WorldWrites | undefined {
  if (!earlier || !later) return later ?? earlier;
  const location = later.location ?? earlier.location;
  const minutes = earlier.minutes === undefined && later.minutes === undefined ? undefined
    : (earlier.minutes ?? 0) + (later.minutes ?? 0);
  const weather = later.weather ?? earlier.weather;
  const byName = new Map<string, DiscoverWrite>();
  for (const entry of [...earlier.discover ?? [], ...later.discover ?? []]) {
    if (!byName.has(entry.name) || entry.description !== undefined) byName.set(entry.name, entry);
  }
  const discover = [...byName.values()];
  const memory = [...earlier.memory ?? [], ...later.memory ?? []];
  const pins = [...earlier.pins ?? [], ...later.pins ?? []];
  const namedWrites = [...earlier.namedWrites ?? [], ...later.namedWrites ?? []];
  const diary = [...earlier.diary ?? [], ...later.diary ?? []];
  const entities = [...earlier.entities ?? [], ...later.entities ?? []];
  const memoryWrites = [...earlier.memoryWrites ?? [], ...later.memoryWrites ?? []];
  const inventory = [...earlier.inventory ?? [], ...later.inventory ?? []];
  const bodies = [...earlier.bodies ?? [], ...later.bodies ?? []];
  const effects = [...earlier.effects ?? [], ...later.effects ?? []];
  return {
    ...(location === undefined ? {} : { location }),
    ...(minutes === undefined ? {} : { minutes }),
    ...(weather === undefined ? {} : { weather }),
    ...(discover.length ? { discover } : {}),
    ...(memory.length ? { memory } : {}),
    ...(pins.length ? { pins } : {}),
    ...(namedWrites.length ? { namedWrites } : {}),
    ...(diary.length ? { diary } : {}),
    ...(entities.length ? { entities } : {}),
    ...(memoryWrites.length ? { memoryWrites } : {}),
    ...(inventory.length ? { inventory } : {}),
    ...(bodies.length ? { bodies } : {}),
    ...(effects.length ? { effects } : {}),
  };
}

/** `writes` without those under `key`; undefined when nothing else is left. */
function without(writes: WorldWrites | undefined, key: keyof WorldWrites): WorldWrites | undefined {
  if (writes?.[key] === undefined) return writes;
  const { [key]: _landed, ...rest } = writes;
  return Object.keys(rest).length ? rest : undefined;
}

/** `writes` without their Effect writes. */
export const withoutEffects = (writes: WorldWrites | undefined) => without(writes, 'effects');

/** `writes` without the weather they set. */
export const withoutWeather = (writes: WorldWrites | undefined) => without(writes, 'weather');

/** `writes` without the minutes they advanced. */
export const withoutMinutes = (writes: WorldWrites | undefined) => without(writes, 'minutes');

/** The base Bodies `writes` set, by owner key; the last write to an owner wins. Undefined when it sets none. */
export function baseWritesOf(writes: WorldWrites | undefined): Record<string, BodyPick> | undefined {
  if (!writes?.bodies?.length) return undefined;
  return Object.fromEntries(writes.bodies.map(({ owner, pick }) => [owner, pick]));
}
