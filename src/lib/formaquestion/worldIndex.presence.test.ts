import { describe, expect, it, vi } from 'vitest';
import { placesOf, startReach } from '@/lib/positionEngine';
import type { Entity, GameLocation } from '@/types';
import { buildWorldIndex } from './worldIndex';

vi.mock('@/lib/positionEngine', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/positionEngine')>();
  return { ...real, placesOf: vi.fn(real.placesOf), startReach: vi.fn(real.startReach) };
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

/** The reach and row reads of one build of a world with `count` locations. */
function workFor(count: number) {
  vi.mocked(startReach).mockClear();
  vi.mocked(placesOf).mockClear();
  const locations: GameLocation[] = Array.from({ length: count }, (_, n) => ({ id: `l${n}`, name: `Place ${n}`, isStarting: n === 0 }));
  buildWorldIndex({
    worldOverview: { name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [] },
    stats: [], locations, entities: Array.from({ length: ENTITIES }, (_, n) => entity(n)), traits: [], dictionaries: [],
  });
  return { reaches: vi.mocked(startReach).mock.calls.length, rows: vi.mocked(placesOf).mock.calls.length };
}

describe('Presence work in one World Index build', () => {
  it('reads each Start place’s reach once and each entity’s rows once, however many locations the world has', () => {
    const small = workFor(3);
    expect(small.reaches).toBe(2);
    expect(small.rows).toBe(ENTITIES);
    expect(workFor(30)).toEqual(small);
  });
});
