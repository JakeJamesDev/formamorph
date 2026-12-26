import type { RequirementState } from '@/lib/traitGates';

/** Each Requirement's Condition clauses, as the "Shown while" line joins them. */
export const requirementClauses = (requirements: readonly RequirementState[]): string[][] => requirements.map((requirement) => requirement.conditions.map((c) => c.clause));
