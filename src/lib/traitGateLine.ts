import { formatList } from '@/i18n/formatLocale';
import type { GateState, RowState } from './traitGates';

/** One row's Conditions joined by "and". */
export const rowText = (row: readonly string[], locale?: string): string => formatList(row, 'conjunction', locale);

/** Rows joined by "or", Conditions by "and". A comma closes an "and" row before the "or", so
 *  "A and B, or C" never reads as "A and (B or C)". */
export function ruleText(rows: readonly (readonly string[])[], locale?: string): string {
  const texts = rows.map((row) => rowText(row, locale));
  if (texts.length === 1 || rows.every((row) => row.length === 1)) return formatList(texts, 'disjunction', locale);
  return `${texts.slice(0, -1).join(', ')}, or ${texts[texts.length - 1]}`;
}

/** "Shown while A and B, or C." for an image's Visibility rule, from each row's Condition clauses; null with no rows.
 *  Author tools, so nothing is left out. */
export function shownWhileLine(rows: readonly (readonly string[])[]): string | null {
  return rows.length ? `Shown while ${ruleText(rows)}.` : null;
}

/**
 * "Requires: A and B, or C." for a locked trait, "Unlocked by: A." for an open one, nothing for an ungated one,
 * each Condition a full clause in the gate's reader's view. The player's line leaves out Hidden targets and drops
 * a row left with none; a locked trait with no row left reads "Locked" (Q12). `revealHidden` is for author tools.
 */
export function gateLine(gate: GateState | undefined, { revealHidden = false } = {}): string | null {
  if (!gate?.rows.length) return null;
  const shown = (rows: readonly RowState[]) => rows
    .map((row) => row.conditions.filter((c) => revealHidden || !c.hidden).map((c) => c.clause))
    .filter((clauses) => clauses.length > 0);
  if (!gate.unlocked) {
    const rows = shown(gate.rows);
    return rows.length ? `Requires: ${ruleText(rows)}.` : 'Locked';
  }
  const holding = shown(gate.rows.filter((row) => row.holds));
  return holding.length ? `Unlocked by: ${ruleText(holding)}.` : null;
}
