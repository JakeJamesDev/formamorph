import { describe, expect, it } from 'vitest';
import { optionRowLines } from './optionStatRowLines';
import type { OptionModifierRow, Stat } from '@/types';

const stat = (id: string, name: string, over: Partial<Stat> = {}): Stat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [], ...over });
const row = (statId: string, facet: OptionModifierRow['facet'], amount: number): OptionModifierRow => ({ id: `${statId}:${facet}`, kind: 'stat', statId, facet, amount });
const world = { stats: [stat('heat', 'Heat', { regenUnit: 'minutes' }), stat('gold', 'Gold')], statGroups: [], entities: [] };

describe('optionRowLines', () => {
  it("names a Regen row's stat unit, and none on another facet or an hourly stat", () => {
    expect(optionRowLines([row('heat', 'regen', -300), row('heat', 'max', 5), row('gold', 'regen', 2)], world)).toEqual([
      { label: 'Heat', facet: 'regen', amount: -300, per: 'minutes' },
      { label: 'Heat', facet: 'max', amount: 5 },
      { label: 'Gold', facet: 'regen', amount: 2 },
    ]);
  });
});
