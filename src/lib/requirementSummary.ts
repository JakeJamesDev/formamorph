// The Requires field's summary: Conditions every Requirement shares, then what each Requirement adds.

import { formatList } from '@/i18n/formatLocale';
import { sameCondition } from '@/lib/traitGates';
import type { Condition, Requirement } from '@/types';

export interface RequirementOptionSummary {
  needs: Condition[];
  blocked: Condition[];
}

/** Requirements as Needs, one-of options and Blocked By; Not Conditions are the blocked ones. */
export interface RequirementsSummary {
  needs: Condition[];
  options: RequirementOptionSummary[];
  blocked: Condition[];
}

const split = (conditions: readonly Condition[]): RequirementOptionSummary => ({
  needs: conditions.filter((c) => !c.not),
  blocked: conditions.filter((c) => c.not),
});

/**
 * `requirements` with the Conditions every Requirement shares factored out, which keeps the rule exact. A Requirement with nothing
 * left after factoring holds whenever the shared part does, so the options drop out. Null for no Requirements.
 */
export function summarizeRequirements(requirements: readonly Requirement[]): RequirementsSummary | null {
  if (!requirements.length) return null;
  const has = (requirement: Requirement, c: Condition) => requirement.all.some((other) => sameCondition(other, c));
  const shared = requirements[0].all.filter((c, i) =>
    requirements.every((requirement) => has(requirement, c)) && requirements[0].all.findIndex((other) => sameCondition(other, c)) === i);
  const rest = requirements.map((requirement) => requirement.all.filter((c) => !shared.some((s) => sameCondition(s, c))));
  const options = rest.some((r) => !r.length) ? [] : rest.map(split);
  return { ...split(shared), options };
}

/** `names` joined as "A", "A and B", or "A, B, and C" in English. */
export const joinAnd = (names: readonly string[]): string => formatList(names, 'conjunction');
