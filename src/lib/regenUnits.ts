import type { RegenUnit, Stat, StatModifierRow } from '@/types';
import { TURN_TIME_UNITS, TURN_TIME_UNIT_HOURS } from './gameClock';

export const REGEN_UNITS: readonly RegenUnit[] = TURN_TIME_UNITS;

export const REGEN_UNIT_LABELS: Record<RegenUnit, string> = {
  minutes: 'Minute',
  hours: 'Hour',
  days: 'Day',
  weeks: 'Week',
};

/** The span a readout names after a Regen amount, as in "-2 / h". */
export const REGEN_UNIT_SHORT: Record<RegenUnit, string> = { minutes: 'min', hours: 'h', days: 'day', weeks: 'wk' };

export const regenUnitOf = (stat: Pick<Stat, 'regenUnit'>): RegenUnit =>
  stat.regenUnit && stat.regenUnit in TURN_TIME_UNIT_HOURS ? stat.regenUnit : 'hours';

// Twelve significant digits hide the float noise of a per-hour round trip, so 1 per day reads back as 1.
const tidy = (n: number) => Number(n.toPrecision(12));

/** The stored per-hour `regen` as the amount per `unit`. */
export const regenPer = (regenPerHour: number, unit: RegenUnit): number => tidy(regenPerHour * TURN_TIME_UNIT_HOURS[unit]);

/** An amount per `unit` as the per-hour `regen` the turn applies. */
export const regenPerHour = (amount: number, unit: RegenUnit): number => amount / TURN_TIME_UNIT_HOURS[unit];

/** A stat row's stored unit from untrusted input: only a Regen row off hours keeps one. */
export const rowRegenUnit = (raw: Record<string, unknown>): { regenUnit?: RegenUnit } => {
  const unit = raw.facet === 'regen' ? REGEN_UNITS.find((one) => one === raw.regenUnit) : undefined;
  return unit && unit !== 'hours' ? { regenUnit: unit } : {};
};

/** The unit a readout of `facet` on `stat` reads in: a Regen change off hours names its stat's unit. */
export const readoutUnit = (facet: StatModifierRow['facet'], stat: Pick<Stat, 'regenUnit'>): { per?: RegenUnit } =>
  (facet === 'regen' && regenUnitOf(stat) !== 'hours' ? { per: regenUnitOf(stat) } : {});

type AmountRow = Pick<StatModifierRow, 'facet' | 'amount' | 'regenUnit'>;

/** The number a stat row shows: a Regen amount per the row's unit, any other as stored. */
export const rowAmountShown = (row: AmountRow): number => (row.facet === 'regen' ? regenPer(row.amount, regenUnitOf(row)) : row.amount);

/** The span after a Regen row's shown amount, such as " per minute"; empty on any other row. */
export const rowPerText = (row: AmountRow): string => (row.facet === 'regen' ? ` per ${REGEN_UNIT_LABELS[regenUnitOf(row)].toLowerCase()}` : '');

/** `row` showing `shown` on `facet`, a Regen row per `unit`. Only a Regen row off hours stores a unit. */
export function rowShowing<R extends AmountRow>(row: R, shown: number, facet: StatModifierRow['facet'] = row.facet, unit: RegenUnit = regenUnitOf(row)): R {
  const { regenUnit: _was, ...rest } = row;
  if (facet !== 'regen') return { ...rest, facet, amount: shown } as R;
  return { ...rest, facet, amount: regenPerHour(shown, unit), ...(unit !== 'hours' && { regenUnit: unit }) } as R;
}
