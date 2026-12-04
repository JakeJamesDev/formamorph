import { describe, expect, it } from 'vitest';
import { EFFECT_PRESETS, presetEffect } from './effectPresets';

const preset = (id: string) => EFFECT_PRESETS.find((one) => one.id === id)!;

describe('a preset Effect', () => {
  it("reads its Regen row per the stat's unit", () => {
    expect(presetEffect(preset('damageOverTime'), 'heat', '', 'minutes').modifiers)
      .toEqual([{ id: expect.any(String), kind: 'stat', statId: 'heat', facet: 'regen', amount: -60, regenUnit: 'minutes' }]);
    expect(presetEffect(preset('damageOverTime'), 'heat').modifiers)
      .toEqual([{ id: expect.any(String), kind: 'stat', statId: 'heat', facet: 'regen', amount: -1 }]);
  });

  it('stores no unit on a value row', () => {
    expect(presetEffect(preset('statBuff'), 'heat', '', 'minutes').modifiers)
      .toEqual([{ id: expect.any(String), kind: 'stat', statId: 'heat', facet: 'value', amount: 5 }]);
  });
});
