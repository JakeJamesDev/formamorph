/** The Effects tab's presets: each fills one stat row and a duration into a blank Effect. No type is stored. */
import { blankEffect, NEW_EFFECT_DURATION } from '@/lib/effects';
import { rowShowing } from '@/lib/regenUnits';
import { randomUUID } from '@/lib/uuid';
import type { Effect, ItemEffectDuration, RegenUnit, StatModifierRow } from '@/types';

const INSTANT: ItemEffectDuration = { kind: 'instant' };

export const EFFECT_PRESETS = [
  { id: 'damageOverTime', name: 'Damage over Time', facet: 'regen', amount: -1, duration: NEW_EFFECT_DURATION },
  { id: 'healOverTime', name: 'Heal over Time', facet: 'regen', amount: 1, duration: NEW_EFFECT_DURATION },
  { id: 'statBuff', name: 'Stat Buff', facet: 'value', amount: 5, duration: NEW_EFFECT_DURATION },
  { id: 'statDebuff', name: 'Stat Debuff', facet: 'value', amount: -5, duration: NEW_EFFECT_DURATION },
  { id: 'instantDamage', name: 'Instant Damage', facet: 'value', amount: -5, duration: INSTANT },
  { id: 'instantHeal', name: 'Instant Heal', facet: 'value', amount: 5, duration: INSTANT },
] as const satisfies readonly { id: string; name: string; facet: StatModifierRow['facet']; amount: number; duration: ItemEffectDuration }[];

export type EffectPreset = (typeof EFFECT_PRESETS)[number];

/** A new Effect from `preset`, acting on `statId`. A blank `name` takes the preset's; a Regen row reads per `unit`. */
export const presetEffect = (preset: EffectPreset, statId: string, name = '', unit: RegenUnit = 'hours'): Effect => ({
  ...blankEffect(name || preset.name),
  duration: { ...preset.duration },
  modifiers: [rowShowing({ id: randomUUID(), kind: 'stat' as const, statId, facet: preset.facet, amount: 0 }, preset.amount, preset.facet, unit)],
});
