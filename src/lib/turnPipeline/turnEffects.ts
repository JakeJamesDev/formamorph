/** A turn's Effect step, which the Turn Landing works out once, at the turn's final end (Q21). */
import type { Effect, EntityStatValues, Item, ModifierLedger } from '@/types';
import { settleModifiers, type HolderStatTraits, type ModifierSettleResult } from '@/lib/modifierSettle';
import { byOrder, eachTurnOrder, filledScriptsAt } from '@/lib/scripts';

/** What the Effect step reads. */
export interface TurnEffects {
  authored: readonly Effect[];
  /** The items a copy's source names, for its unidentified face. */
  items?: readonly Item[];
  ledger: ModifierLedger | undefined;
  entityStats: EntityStatValues;
  traitsOf: HolderStatTraits;
}

/** One Effect Copy whose Each Turn scripts run this turn. */
export interface EffectTickCopy {
  holderId: string;
  copyId: string;
  effectId: string;
}

/** The Effect step of a turn: the expiry, null when the turn held no copy, then the copies that tick. */
export interface TurnEffectStep {
  expiry: ModifierSettleResult | null;
  /** Holders in ledger order, each holder's copies by their Effect's Each Turn order, then ledger order (R29, Q7). */
  ticks: EffectTickCopy[];
}

/** The Effect step at `now`, the turn's end: every copy whose end time it reached ends, then each copy still
 *  held whose Effect has an Each Turn script ticks, once per copy (R29). */
export function turnEffectsAt(effects: TurnEffects, now: number): TurnEffectStep {
  if (!effects.ledger || !Object.keys(effects.ledger).length) return { expiry: null, ticks: [] };
  const expiry = settleModifiers(
    { ledger: effects.ledger, entityStats: effects.entityStats, now, expire: true },
    { effects: effects.authored, ...(effects.items && { items: effects.items }) }, effects.traitsOf,
  );
  // The Effects that tick, each with its Each Turn order.
  const tickOrder = new Map(effects.authored.filter((effect) => filledScriptsAt(effect, 'eachTurn').length)
    .map((effect) => [effect.id, eachTurnOrder(effect)]));
  // Each holder's ticks sort by their Effect's Each Turn order; the ledger order breaks ties (Q7).
  const ticks = Object.entries(expiry.ledger).flatMap(([holderId, copies]) => byOrder(copies
    .flatMap(({ copyId, origin }) => (origin.kind === 'effect' && tickOrder.has(origin.effectId) ? [{ holderId, copyId, effectId: origin.effectId }] : [])),
  (tick) => tickOrder.get(tick.effectId)));
  return { expiry, ticks };
}
