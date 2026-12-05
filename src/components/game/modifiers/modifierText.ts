import { formatTimeLeft } from '@/lib/gameClock';
import { formatNumber } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { regenPer } from '@/lib/regenUnits';
import type { RegenUnit } from '@/types';
import type { ModifierSource, ModifierTime, StatFacet } from './types';

/** The reserved name of a Hidden Effect's line. */
export const unknownSourceName = (): string => i18n.t(($) => $.game.modifiers.unknownSource);

/** The name a source shows, or null when it shows none. */
export const sourceName = (source: ModifierSource): string | null => (source.hidden ? unknownSourceName() : source.name);

/** The time a Modifier has left, or null while its source holds it. */
export function timeText(time: ModifierTime): string | null {
  if (time.kind === 'held') return null;
  return time.kind === 'permanent'
    ? i18n.t(($) => $.game.modifiers.untilRemoved)
    : i18n.t(($) => $.game.modifiers.timeLeft, { time: formatTimeLeft(time.hoursLeft) });
}

/** A number to a tenth, whole when it is whole: the one precision every breakdown line uses, so they add up. */
export function numberText(value: number): string {
  return formatNumber(Math.round(value * 10) / 10, { maximumFractionDigits: 1 });
}

/** A signed amount to a tenth. */
const signedText = (amount: number): string => `${Math.round(amount * 10) < 0 ? '-' : '+'}${numberText(Math.abs(amount))}`;

/** A per-hour Regen amount, signed, per `per`. One a tenth would show as zero keeps its first digit. */
// eslint-disable-next-line no-restricted-syntax -- a RegenUnit id
export function regenAmountText(perHour: number, per: RegenUnit = 'hours'): string {
  const shown = regenPer(perHour, per);
  if (shown === 0 || Math.round(shown * 10) !== 0) return signedText(shown);
  return `${shown < 0 ? '-' : '+'}${formatNumber(Math.abs(shown), { maximumSignificantDigits: 1 })}`;
}

/** A signed amount; a Regen amount is per hour and reads per `per`, as in "-2 / h". */
// eslint-disable-next-line no-restricted-syntax -- a RegenUnit id
export function amountText(amount: number, facet: StatFacet, per: RegenUnit = 'hours'): string {
  return facet === 'regen' ? perUnitText(regenAmountText(amount, per), per) : signedText(amount);
}

/** A Regen amount per its unit, as in "-2 / h". */
function perUnitText(amount: string, per: RegenUnit): string {
  switch (per) {
    case 'minutes': return i18n.t(($) => $.game.modifiers.perUnit.minutes, { amount });
    case 'hours': return i18n.t(($) => $.game.modifiers.perUnit.hours, { amount });
    case 'days': return i18n.t(($) => $.game.modifiers.perUnit.days, { amount });
    case 'weeks': return i18n.t(($) => $.game.modifiers.perUnit.weeks, { amount });
  }
}

/** The gain or loss color of an amount; none at zero. */
export const toneClass = (amount: number): string | undefined => {
  const tenths = Math.round(amount * 10);
  return tenths > 0 ? 'text-success' : tenths < 0 ? 'text-destructive' : undefined;
};

/** The heading of a bound facet's lines. */
export function facetLabel(facet: Exclude<StatFacet, 'value'>): string {
  switch (facet) {
    case 'max': return i18n.t(($) => $.game.modifiers.facet.max);
    case 'min': return i18n.t(($) => $.game.modifiers.facet.min);
    case 'regen': return i18n.t(($) => $.game.modifiers.facet.regen);
  }
}

/** A stat's name with its bound, as in "Max Health". */
export function boundStatName(facet: 'max' | 'min', statName: string): string {
  return facet === 'max'
    ? i18n.t(($) => $.game.modifiers.statMax, { stat: statName })
    : i18n.t(($) => $.game.modifiers.statMin, { stat: statName });
}
