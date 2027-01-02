import { FIXED_FORMAT_LOCALE, formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import type { GateState, RequirementState } from './traitGates';

/** One Requirement's Conditions joined by "and". */
export const requirementText = (conditions: readonly string[], locale?: string): string => formatList(conditions, 'conjunction', locale);

/** Two Requirements joined by "or" after a comma; the fixed locale keeps the English that a script reads. */
const twoRequirements = (first: string, second: string, locale?: string): string =>
  (locale === FIXED_FORMAT_LOCALE ? `${first}${fixedEnglish(', or ')}${second}` : i18n.t(($) => $.game.traitGateLine.twoRows, { first, second }));

/** Requirements joined by "or", Conditions by "and". A comma closes an "and" Requirement before the "or", so
 *  "A and B, or C" never reads as "A and (B or C)". */
export function ruleText(requirements: readonly (readonly string[])[], locale?: string): string {
  const texts = requirements.map((conditions) => requirementText(conditions, locale));
  if (texts.length === 2 && requirements.some((conditions) => conditions.length > 1)) return twoRequirements(texts[0], texts[1], locale);
  return formatList(texts, 'disjunction', locale);
}

/** "Shown while A and B, or C." for an image's Visibility rule, from each Requirement's Condition clauses; null with none.
 *  Author tools, so nothing is left out. */
export function shownWhileLine(requirements: readonly (readonly string[])[]): string | null {
  return requirements.length ? i18n.t(($) => $.game.traitGateLine.shownWhile, { rule: ruleText(requirements) }) : null;
}

/**
 * "Requires: A and B, or C." for a locked trait, "Unlocked by: A." for an open one, nothing for an ungated one,
 * each Condition a full clause in the gate's reader's view. The player's line leaves out Hidden targets and drops
 * a Requirement left with none; a locked trait with no Requirement left reads "Locked" (Q12). `revealHidden` is for author tools.
 */
export function gateLine(gate: GateState | undefined, { revealHidden = false } = {}): string | null {
  if (!gate?.requirements.length) return null;
  if (!gate.unlocked) return requiresLine(gate.requirements, { revealHidden }) ?? i18n.t(($) => $.game.traitGateLine.locked);
  const holding = shownClauses(gate.requirements.filter((requirement) => requirement.holds), revealHidden);
  return holding.length ? i18n.t(($) => $.game.traitGateLine.unlockedBy, { rule: ruleText(holding) }) : null;
}

/** Each Requirement's Condition clauses the reader may see; a Requirement left with none is dropped. */
const shownClauses = (requirements: readonly RequirementState[], revealHidden: boolean): string[][] => requirements
  .map((requirement) => requirement.conditions.filter((c) => revealHidden || !c.hidden).map((c) => c.clause))
  .filter((clauses) => clauses.length > 0);

/** "Requires: A and B, or C." from the Requirements of an unmet rule; null when the reader may see none. */
export function requiresLine(requirements: readonly RequirementState[], { revealHidden = false } = {}): string | null {
  const shown = shownClauses(requirements, revealHidden);
  return shown.length ? i18n.t(($) => $.game.traitGateLine.requires, { rule: ruleText(shown) }) : null;
}
