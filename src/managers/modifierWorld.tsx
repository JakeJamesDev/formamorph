import { createContext, useContext, useMemo } from 'react';
import { slicesToRead, useAuthoredWorldPick, useDerivedWorldOptional } from '@/contexts/authoredWorldStore';
import { useRuleSource } from '@/contexts/RuleSourceContext';
import { effectsInTabOrder } from '@/lib/effectGroupTree';
import { labelPlaceholders } from '@/lib/placementLetters';
import { skillsInTabOrder } from '@/lib/skillGroupTree';
import { resolvedEntityStats } from '@/lib/statLinks';
import type { Body, Effect, Skill, Stat, Trait } from '@/types';

/** What Modifier rows pick from: each entity's own stats, the rule source's trait owners, the Effects and
 *  Skills in tab order, and the Bodies. `label` letters a name's chips; `traitLabel` letters by the rule source's placeholders. */
export interface ModifierWorld {
  statOwners: readonly { id: string; name: string; stats: readonly Stat[] }[];
  traitOwners: readonly { id: string; name: string; traits: readonly Trait[] }[];
  effects: readonly Effect[];
  bodies: readonly Body[];
  skills: readonly Skill[];
  label: (name: string) => string;
  traitLabel: (name: string) => string;
}

/** A fixed world for a host with no loaded world, such as the Design System reference. */
export const ModifierWorldContext = createContext<ModifierWorld | null>(null);

const reads = slicesToRead('stats', 'statGroups', 'entities', 'effects', 'effectGroups', 'bodies', 'skills', 'skillGroups');

/** The fixed world in scope, else the loaded world's; empty outside both. */
export function useModifierWorld(): ModifierWorld {
  const fixed = useContext(ModifierWorldContext);
  const data = useAuthoredWorldPick(reads);
  const source = useRuleSource();
  const placeholders = useDerivedWorldOptional('allPlaceholders');
  return useMemo(() => {
    if (fixed) return fixed;
    const { stats, statGroups, entities, effects, effectGroups, bodies, skills, skillGroups } = data ?? {};
    const seen = new Set<string>();
    const statOwners = stats && statGroups && entities
      ? entities.flatMap((entity) => {
        const own = resolvedEntityStats({ stats, statGroups }, entity).filter((s) => !seen.has(s.id) && seen.add(s.id));
        return own.length ? [{ id: entity.id, name: entity.name, stats: own }] : [];
      })
      : [];
    return {
      statOwners,
      traitOwners: source?.gateInput.owners ?? [],
      effects: effects && effectGroups ? effectsInTabOrder(effectGroups, effects) : [],
      bodies: bodies ?? [],
      skills: skills && skillGroups ? skillsInTabOrder(skillGroups, skills) : [],
      label: (name: string) => (placeholders ? labelPlaceholders(name, placeholders) : name),
      traitLabel: (name: string) => (source ? labelPlaceholders(name, source.placeholders) : name),
    };
  }, [fixed, data, source, placeholders]);
}
