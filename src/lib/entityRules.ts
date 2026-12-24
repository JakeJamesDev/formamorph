// An entity's own Requirement Rows outside its traits: its images' Visibility rules, its Enabled gate, its Routines'
// Requires, its own stats' Enabled gates, and the gates its links override.

import type { BlueprintOverride, Entity, Stat, TraitRequirement, TraitRequirementRow } from '@/types';
import { hasImageRules, withImageRules, type ImageBearing } from './entityImages';
import { hasEnabledGate } from './inPlayGates';
import { mapConditions } from './requirementRows';

type RuleBearing = ImageBearing & Pick<Entity, 'enabledWhen' | 'routines' | 'traitLinks' | 'statLinks'> & { stats?: Stat[] };
type GateLink<K extends string> = { overrides?: Record<string, Partial<Record<K, BlueprintOverride<TraitRequirementRow[]>>>> };

const hasLinkGate = <K extends string>(links: readonly GateLink<K>[] | undefined, field: K): boolean =>
  !!links?.some((link) => Object.values(link.overrides ?? {}).some((fields) => fields?.[field]));

/** The links with `map` over the Conditions of both sides of each override of `field`. */
const withLinkGates = <K extends string, L extends GateLink<K>>(links: L[], field: K, map: (req: TraitRequirement) => TraitRequirement): L[] =>
  links.map((link) => (hasLinkGate([link], field)
    ? {
      ...link,
      overrides: Object.fromEntries(Object.entries(link.overrides ?? {}).map(([id, fields]) => {
        const gate = fields?.[field];
        return [id, gate ? { ...fields, [field]: { value: mapConditions(gate.value, map), blueprint: mapConditions(gate.blueprint, map) } } : fields];
      })),
    }
    : link));

const hasRoutineGate = (entity: RuleBearing): boolean => !!entity.routines?.some((r) => r.requires?.length);

const hasStatGate = (entity: RuleBearing): boolean => !!entity.stats?.some(hasEnabledGate);

/** Whether the entity carries an image Visibility rule, an Enabled gate, a gated Routine, a gated own stat or a link
 *  that overrides a gate. */
export const hasEntityRules = (entity: RuleBearing): boolean =>
  hasImageRules(entity) || hasEnabledGate(entity) || hasRoutineGate(entity) || hasStatGate(entity)
  || hasLinkGate(entity.traitLinks, 'requires') || hasLinkGate(entity.statLinks, 'enabledWhen');

/** The entity with `map` over every Condition of its image rules, its Enabled gate, its Routines' Requires, its
 *  own stats' Enabled gates and the gates its links override; the same entity when it carries none. */
export function withEntityRules<T extends RuleBearing>(entity: T, map: (req: TraitRequirement) => TraitRequirement): T {
  if (!hasEntityRules(entity)) return entity;
  const imaged = withImageRules(entity, map);
  const enabled = entity.enabledWhen?.length ? { ...imaged, enabledWhen: mapConditions(entity.enabledWhen, map) } : imaged;
  const routed = hasRoutineGate(entity)
    ? { ...enabled, routines: entity.routines?.map((r) => (r.requires?.length ? { ...r, requires: mapConditions(r.requires, map) } : r)) }
    : enabled;
  const linked = {
    ...routed,
    ...(hasLinkGate(entity.traitLinks, 'requires') && { traitLinks: withLinkGates(entity.traitLinks!, 'requires', map) }),
    ...(hasLinkGate(entity.statLinks, 'enabledWhen') && { statLinks: withLinkGates(entity.statLinks!, 'enabledWhen', map) }),
  };
  if (!hasStatGate(entity)) return linked;
  const stats = entity.stats?.map((s) => (s.enabledWhen?.length ? { ...s, enabledWhen: mapConditions(s.enabledWhen, map) } : s));
  return { ...linked, stats };
}
