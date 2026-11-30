import { describe, expect, it } from 'vitest';
import { addBoundDeltas } from './modifierDelta';
import { deriveEffectiveStats, seedStatBases } from './traitRuntime';
import type { PlayerStat, Trait } from '@/types';

const hp = seedStatBases([{ id: 'hp', name: 'Health', type: 'number', description: '', min: 0, max: 10, value: 5, regen: 1, descriptors: [] } as PlayerStat]);
const trait = (id: string, rows: Trait['modifiers']): Trait => ({ id, name: id, modifiers: rows });

describe('the Modifier delta', () => {
  it('sums min, max and regen rows per stat and skips value rows', () => {
    const out = addBoundDeltas(new Map(), [
      { statId: 'hp', facet: 'max', amount: 4 }, { statId: 'hp', facet: 'max', amount: 1 }, { statId: 'hp', facet: 'regen', amount: -2 },
      { statId: 'hp', facet: 'value', amount: 99 }, { statId: 'mp', facet: 'min', amount: 3 },
    ], 2);
    expect(out).toEqual(new Map([['hp', { max: 10, regen: -4 }], ['mp', { min: 6 }]]));
  });

  it('carries a trait\'s bound rows and its holder\'s other Modifiers into one stat\'s bounds', () => {
    const tough = trait('tough', [
      { id: 'a', kind: 'stat', statId: 'hp', facet: 'max', amount: 5 }, { id: 'b', kind: 'stat', statId: 'hp', facet: 'regen', amount: 2 },
      { id: 'c', kind: 'stat', statId: 'hp', facet: 'min', amount: 1 }, { id: 'd', kind: 'stat', statId: 'hp', facet: 'value', amount: 50 },
    ]);
    const [derived] = deriveEffectiveStats([{ ...hp[0], modifierDelta: { max: 3 } }], [tough]);
    expect(derived).toMatchObject({ min: 1, max: 18, regen: 3, value: 5 });
  });
});
