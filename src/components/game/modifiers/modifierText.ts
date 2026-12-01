import { formatTimeLeft } from '@/lib/gameClock';
import type { StatChange } from '@/types';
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

/** A signed amount; regen reads per hour. */
export function amountText(amount: number, facet: StatFacet): string {
  const body = numberText(Math.abs(amount));
  const sign = Math.round(amount * 10) < 0 ? '-' : '+';
  return `${sign}${body}${facet === 'regen' ? ' / h' : ''}`;
}

/** The gain or loss color of an amount; none at zero. */
export const toneClass = (amount: number): string | undefined => {
  const tenths = Math.round(amount * 10);
  return tenths > 0 ? 'text-success' : tenths < 0 ? 'text-destructive' : undefined;
};

/** The facet a trait's stat row moves; a Starting row moves the value. */
export const facetOf = (change: Pick<StatChange, 'type'>): StatFacet =>
  (change.type === 'min' || change.type === 'max' || change.type === 'regen' ? change.type : 'value');

export const FACET_LABELS: Record<Exclude<StatFacet, 'value'>, string> = { max: 'Max', min: 'Min', regen: 'Regen' };
