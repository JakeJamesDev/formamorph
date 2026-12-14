/** The presets of a trait group's Pick Count. */
import type { TraitGroup } from '@/types';

export type PickPreset = 'any' | 'exactlyOne' | 'upToOne' | 'custom';

export const PICK_PRESETS: Record<Exclude<PickPreset, 'custom'>, Pick<TraitGroup, 'minPicks' | 'maxPicks'>> = {
  any: { minPicks: undefined, maxPicks: undefined },
  exactlyOne: { minPicks: 1, maxPicks: 1 },
  upToOne: { minPicks: undefined, maxPicks: 1 },
};

/** The preset a group's counts match; custom when none does. */
export function pickPresetOf({ minPicks, maxPicks }: Pick<TraitGroup, 'minPicks' | 'maxPicks'>): PickPreset {
  const min = minPicks ?? 0;
  if (maxPicks === undefined) return min === 0 ? 'any' : 'custom';
  if (maxPicks === 1) return min === 0 ? 'upToOne' : min === 1 ? 'exactlyOne' : 'custom';
  return 'custom';
}
