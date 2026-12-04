import { formatTimeLeft } from '@/lib/gameClock';
import { REGEN_UNIT_SHORT, regenPer } from '@/lib/regenUnits';
import type { RegenUnit } from '@/types';
import type { ModifierSource, ModifierTime, StatFacet } from './types';

/** The reserved name of a Hidden Effect's line. */
export const UNKNOWN_SOURCE = 'Unknown source';

/** The name a source shows, or null when it shows none. */
export const sourceName = (source: ModifierSource): string | null => (source.hidden ? UNKNOWN_SOURCE : source.name);

/** The time a Modifier has left, or null while its source holds it. */
export function timeText(time: ModifierTime): string | null {
  if (time.kind === 'held') return null;
  return time.kind === 'permanent' ? 'Until Removed' : `${formatTimeLeft(time.hoursLeft)} left`;
}

/** A number to a tenth, whole when it is whole: the one precision every breakdown line uses, so they add up. */
export function numberText(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** A signed amount to a tenth. */
const signedText = (amount: number): string => `${Math.round(amount * 10) < 0 ? '-' : '+'}${numberText(Math.abs(amount))}`;

/** A per-hour Regen amount, signed, per `per`. One a tenth would show as zero keeps its first digit. */
export function regenAmountText(perHour: number, per: RegenUnit = 'hours'): string {
  const shown = regenPer(perHour, per);
  if (shown === 0 || Math.round(shown * 10) !== 0) return signedText(shown);
  return `${shown < 0 ? '-' : '+'}${Number(Math.abs(shown).toPrecision(1))}`;
}

/** A signed amount; a Regen amount is per hour and reads per `per`, as in "-2 / h". */
export function amountText(amount: number, facet: StatFacet, per: RegenUnit = 'hours'): string {
  return facet === 'regen' ? `${regenAmountText(amount, per)} / ${REGEN_UNIT_SHORT[per]}` : signedText(amount);
}

/** The gain or loss color of an amount; none at zero. */
export const toneClass = (amount: number): string | undefined => {
  const tenths = Math.round(amount * 10);
  return tenths > 0 ? 'text-success' : tenths < 0 ? 'text-destructive' : undefined;
};

export const FACET_LABELS: Record<Exclude<StatFacet, 'value'>, string> = { max: 'Max', min: 'Min', regen: 'Regen' };
