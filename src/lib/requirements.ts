// Requirements: "and" inside one, "or" between them.

import type { Condition, Requirement } from '@/types';

/** Every Condition across `requirements`, in authored order. */
export const conditionsOf = (requirements: readonly Requirement[] | undefined): Condition[] =>
  (requirements ?? []).flatMap((requirement) => requirement.all);

/** `requirements` with `map` applied to every Condition. */
export const mapConditions = (
  requirements: readonly Requirement[], map: (condition: Condition) => Condition,
): Requirement[] => requirements.map((requirement) => ({ all: requirement.all.map(map) }));

/** The Not flag to spread into a Condition: present only when `not` is exactly true. */
export const notFlag = (not: unknown): { not?: true } => (not === true ? { not: true } : {});

/** Whether a gate of `requirements` holds: it has no Requirements, or every Condition of some Requirement holds. */
export const requirementsHold = (requirements: readonly Requirement[] | undefined, holds: (condition: Condition) => boolean): boolean =>
  !requirements?.length || requirements.some((requirement) => requirement.all.every(holds));
