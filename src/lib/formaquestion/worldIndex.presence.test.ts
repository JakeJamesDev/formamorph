import { describe, expect, it, vi } from 'vitest';
import { gatesOf } from '@/lib/gates';
import { startingLocationIds } from '@/lib/locationGraph';
import { placesOf, startReach } from '@/lib/positionEngine';
import type { Entity, GameLocation } from '@/types';
import { buildWorldIndex } from './worldIndex';

vi.mock('@/lib/positionEngine', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/positionEngine')>();
  return { ...real, placesOf: vi.fn(real.placesOf), startReach: vi.fn(real.startReach) };
});

vi.mock('@/lib/gates', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/gates')>();
  return { ...real, gatesOf: vi.fn(real.gatesOf) };
});
vi.mock('@/lib/locationGraph', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/locationGraph')>();
  return { ...real, startingLocationIds: vi.fn(real.startingLocationIds) };
});

// The World Index reads each entity's Presence on its own page and on every location's page.

const ENTITIES = 6;

const entity = (n: number): Entity => ({
  id: `e${n}`, name: `Walker ${n}`, kind: 'unique',
  routines: [{
    id: 'day', name: 'Day',
    starts: [{ id: `s${n}`, place: `l${n % 2}`, weight: 1, schedule: [{ id: `r${n}`, time: 'allDay', action: { kind: 'stay', place: `l${n % 2}` } }] }],
  }],
});

/** The repeated reads of one build of a world with `count` locations and `traits` traits. */
function workFor(count: number, traits = 1) {
  vi.clearAllMocks();
  const locations: GameLocation[] = Array.from({ length: count }, (_, n) => ({ id: `l${n}`, name: `Place ${n}`, isStarting: n === 0 }));
  buildWorldIndex({
    worldOverview: { name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [] },
    stats: [], locations, entities: Array.from({ length: ENTITIES }, (_, n) => entity(n)), dictionaries: [],
    traits: Array.from({ length: traits }, (_, n) => ({ id: `t${n}`, name: `Trait ${n}`, statChanges: [], modifiers: [] })),
  });
  return {
    reaches: vi.mocked(startReach).mock.calls.length,
    rows: vi.mocked(placesOf).mock.calls.length,
    starts: vi.mocked(startingLocationIds).mock.calls.length,
    locationGates: vi.mocked(gatesOf).mock.calls.filter(([kind]) => kind === 'location').length,
  };
}

describe('Presence work in one World Index build', () => {
  it('reads each Start place’s reach once and each entity’s rows once, however many locations the world has', () => {
    const small = workFor(3);
    expect(small.reaches).toBe(2);
    expect(small.rows).toBe(ENTITIES);
    const large = workFor(30);
    expect([large.reaches, large.rows, large.starts]).toEqual([small.reaches, small.rows, small.starts]);
  });

  it('reads each location’s Conditions for trait users once, however many traits the world has', () => {
    expect(workFor(5, 20).locationGates).toBe(workFor(5, 2).locationGates);
  });
});
