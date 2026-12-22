import { createContext, useContext, useMemo } from 'react';
import { useGameDataOptional } from '@/contexts/GameDataContext';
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

/** The fixed world in scope, else the loaded world's; empty outside both. */
export function useModifierWorld(): ModifierWorld {
  const fixed = useContext(ModifierWorldContext);
  const data = useGameDataOptional();
  const source = useRuleSource();
  const stats = data?.stats;
  const statGroups = data?.statGroups;
  const entities = data?.entities;
  const effects = data?.effects;
  const effectGroups = data?.effectGroups;
  const bodies = data?.bodies;
  const skills = data?.skills;
  const skillGroups = data?.skillGroups;
  const placeholders = data?.placeholders;
  return useMemo(() => {
    if (fixed) return fixed;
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
  }, [fixed, stats, statGroups, entities, source, effects, effectGroups, bodies, skills, skillGroups, placeholders]);
}
