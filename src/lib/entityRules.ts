// An entity's own Requirement Rows outside its traits: its images' Visibility rules, its Enabled gate, its Routines'
// Requires and its own stats' Enabled gates.

import type { Entity, Stat, TraitRequirement } from '@/types';
import { hasImageRules, withImageRules, type ImageBearing } from './entityImages';
import { hasEnabledGate } from './inPlayGates';
import { mapConditions } from './requirementRows';

type RuleBearing = ImageBearing & Pick<Entity, 'enabledWhen' | 'routines'> & { stats?: Stat[] };

const hasRoutineGate = (entity: RuleBearing): boolean => !!entity.routines?.some((r) => r.requires?.length);

const hasStatGate = (entity: RuleBearing): boolean => !!entity.stats?.some(hasEnabledGate);

/** Whether the entity carries an image Visibility rule, an Enabled gate, a gated Routine or a gated own stat. */
export const hasEntityRules = (entity: RuleBearing): boolean =>
  hasImageRules(entity) || hasEnabledGate(entity) || hasRoutineGate(entity) || hasStatGate(entity);

/** The entity with `map` over every Condition of its image rules, its Enabled gate, its Routines' Requires and its
 *  own stats' Enabled gates; the same entity when it carries none. */
export function withEntityRules<T extends RuleBearing>(entity: T, map: (req: TraitRequirement) => TraitRequirement): T {
  const imaged = withImageRules(entity, map);
  const enabled = entity.enabledWhen?.length ? { ...imaged, enabledWhen: mapConditions(entity.enabledWhen, map) } : imaged;
  const routed = hasRoutineGate(entity)
    ? { ...enabled, routines: entity.routines?.map((r) => (r.requires?.length ? { ...r, requires: mapConditions(r.requires, map) } : r)) }
    : enabled;
  if (!hasStatGate(entity)) return routed;
  const stats = entity.stats?.map((s) => (s.enabledWhen?.length ? { ...s, enabledWhen: mapConditions(s.enabledWhen, map) } : s));
  return { ...routed, stats };
}
