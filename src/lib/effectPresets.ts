/** The Effects tab's presets: each fills one stat row and a duration into a blank Effect. No type is stored. */
import { i18n } from '@/i18n/instance';
import { blankEffect, NEW_EFFECT_DURATION } from '@/lib/effects';
import { rowShowing } from '@/lib/regenUnits';
import { randomUUID } from '@/lib/uuid';
import type { Effect, ItemEffectDuration, RegenUnit, StatModifierRow } from '@/types';

const INSTANT: ItemEffectDuration = { kind: 'instant' };

/** Each preset's name is read at the call, so a new Effect takes the UI Language of its creation. */
/* eslint-disable no-restricted-syntax -- preset and facet ids; each name is a getter */
export const EFFECT_PRESETS = [
  { id: 'damageOverTime', get name() { return i18n.t(($) => $.game.effectPresets.damageOverTime); }, facet: 'regen', amount: -1, duration: NEW_EFFECT_DURATION },
  { id: 'healOverTime', get name() { return i18n.t(($) => $.game.effectPresets.healOverTime); }, facet: 'regen', amount: 1, duration: NEW_EFFECT_DURATION },
  { id: 'statBuff', get name() { return i18n.t(($) => $.game.effectPresets.statBuff); }, facet: 'value', amount: 5, duration: NEW_EFFECT_DURATION },
  { id: 'statDebuff', get name() { return i18n.t(($) => $.game.effectPresets.statDebuff); }, facet: 'value', amount: -5, duration: NEW_EFFECT_DURATION },
  { id: 'instantDamage', get name() { return i18n.t(($) => $.game.effectPresets.instantDamage); }, facet: 'value', amount: -5, duration: INSTANT },
  { id: 'instantHeal', get name() { return i18n.t(($) => $.game.effectPresets.instantHeal); }, facet: 'value', amount: 5, duration: INSTANT },
] as const satisfies readonly { id: string; name: string; facet: StatModifierRow['facet']; amount: number; duration: ItemEffectDuration }[];
/* eslint-enable no-restricted-syntax */

export type EffectPreset = (typeof EFFECT_PRESETS)[number];

/** A new Effect from `preset`, acting on `statId`. A blank `name` takes the preset's; a Regen row reads per `unit`. */
export const presetEffect = (preset: EffectPreset, statId: string, name?: string, unit?: RegenUnit): Effect => ({
  ...blankEffect(name || preset.name),
  duration: { ...preset.duration },
  modifiers: [rowShowing({ id: randomUUID(), kind: 'stat' as const, statId, facet: preset.facet, amount: 0 }, preset.amount, preset.facet, unit ?? 'hours')],
});
