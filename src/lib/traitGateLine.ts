import { FIXED_FORMAT_LOCALE, formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import type { GateState, RowState } from './traitGates';

/** One row's Conditions joined by "and". */
export const rowText = (row: readonly string[], locale?: string): string => formatList(row, 'conjunction', locale);

/** Two rows joined by "or" after a comma; the fixed locale keeps the English that a script reads. */
const twoRows = (first: string, second: string, locale?: string): string =>
  (locale === FIXED_FORMAT_LOCALE ? `${first}${fixedEnglish(', or ')}${second}` : i18n.t(($) => $.game.traitGateLine.twoRows, { first, second }));

/** Rows joined by "or", Conditions by "and". A comma closes an "and" row before the "or", so
 *  "A and B, or C" never reads as "A and (B or C)". */
export function ruleText(rows: readonly (readonly string[])[], locale?: string): string {
  const texts = rows.map((row) => rowText(row, locale));
  if (texts.length === 2 && rows.some((row) => row.length > 1)) return twoRows(texts[0], texts[1], locale);
  return formatList(texts, 'disjunction', locale);
}

/** "Shown while A and B, or C." for an image's Visibility rule, from each row's Condition clauses; null with no rows.
 *  Author tools, so nothing is left out. */
export function shownWhileLine(rows: readonly (readonly string[])[]): string | null {
  return rows.length ? i18n.t(($) => $.game.traitGateLine.shownWhile, { rule: ruleText(rows) }) : null;
}

/**
 * "Requires: A and B, or C." for a locked trait, "Unlocked by: A." for an open one, nothing for an ungated one,
 * each Condition a full clause in the gate's reader's view. The player's line leaves out Hidden targets and drops
 * a row left with none; a locked trait with no row left reads "Locked" (Q12). `revealHidden` is for author tools.
 */
export function gateLine(gate: GateState | undefined, { revealHidden = false } = {}): string | null {
  if (!gate?.rows.length) return null;
  if (!gate.unlocked) return requiresLine(gate.rows, { revealHidden }) ?? i18n.t(($) => $.game.traitGateLine.locked);
  const holding = shownClauses(gate.rows.filter((row) => row.holds), revealHidden);
  return holding.length ? i18n.t(($) => $.game.traitGateLine.unlockedBy, { rule: ruleText(holding) }) : null;
}

/** Each row's Condition clauses the reader may see; a row left with none is dropped. */
const shownClauses = (rows: readonly RowState[], revealHidden: boolean): string[][] => rows
  .map((row) => row.conditions.filter((c) => revealHidden || !c.hidden).map((c) => c.clause))
  .filter((clauses) => clauses.length > 0);

/** "Requires: A and B, or C." from the rows of an unmet rule; null when the reader may see none. */
export function requiresLine(rows: readonly RowState[], { revealHidden = false } = {}): string | null {
  const shown = shownClauses(rows, revealHidden);
  return shown.length ? i18n.t(($) => $.game.traitGateLine.requires, { rule: ruleText(shown) }) : null;
}
