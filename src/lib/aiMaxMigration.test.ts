import { describe, expect, it } from 'vitest';
import { APP_VERSION, migrateSave } from './version';
import { deriveEffectiveStats } from './traitRuntime';
import type { PlayerStat, SaveObject } from '@/types';

const stat = (over: Partial<PlayerStat> & { aiMaxDelta?: number } = {}): PlayerStat => ({
  id: 'hp', name: 'Health', type: 'number', description: '', min: 0, max: 115, value: 110, regen: 0, descriptors: [],
  baseMin: 0, baseMax: 100, baseRegen: 0, ...over,
});

/** A shipped save whose AI raised the global and an entity's Health cap by 15, kept apart from the base. */
const shipped = (): SaveObject => ({
  name: 'Shipped', version: APP_VERSION, stateHistory: [],
  currentState: { globalStats: [stat({ aiMaxDelta: 15 })], globalTraits: [], entityStats: { bram: [stat({ aiMaxDelta: 15 })] } },
}) as unknown as SaveObject;

describe('a shipped save\'s AI cap moves', () => {
  it('fold into the max\'s base, so every stat derives the cap it had', () => {
    const { currentState } = migrateSave(shipped());
    for (const stats of [currentState.globalStats, currentState.entityStats?.bram ?? []]) {
      expect(stats[0]).not.toHaveProperty('aiMaxDelta');
      expect(stats[0].baseMax).toBe(115);
      expect(deriveEffectiveStats(stats, [])[0]).toMatchObject({ max: 115, value: 110 });
    }
  });

  it('migrate once: a second pass changes nothing', () => {
    const once = migrateSave(shipped());
    expect(migrateSave(once).currentState).toEqual(once.currentState);
  });
});
