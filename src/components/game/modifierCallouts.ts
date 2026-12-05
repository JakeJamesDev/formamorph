import React from 'react';
import type { EffectEvent } from '@/lib/modifierSettle';
import { useMountedRef } from '@/lib/useMountedRef';
import { CALLOUT_MS } from './modifiers/ModifierCallout';
import { i18n } from '@/i18n/instance';
import type { RegenUnit } from '@/types';
import { amountText, regenAmountText } from './modifiers/modifierText';
import type { ModifierCalloutView, ModifierSource, StatFacet } from './modifiers/types';

/** The stat row a callout lands on: the holder's ledger key and the stat id. */
// eslint-disable-next-line i18next/no-literal-string -- a map key the player never reads
export const calloutRowKey = (holderId: string, statId: string): string => `${holderId}\u0000${statId}`;

type ChangeEvent = Extract<EffectEvent, { kind: 'change' }>;

/** Whether a change shows a callout: an application by an item, an Effect or a script; never Narration or Regen. */
const callsOut = (event: EffectEvent): event is ChangeEvent =>
  event.kind === 'change' && !event.ending && event.source?.kind !== 'ai' && event.source?.kind !== 'regen';

const facetOrder: readonly StatFacet[] = ['max', 'min', 'value', 'regen'];

/** The cause key every Hidden Effect shares, so none is told apart from another. */
// eslint-disable-next-line no-restricted-syntax -- a map key the player never reads
const HIDDEN_CAUSE = '\u0000hidden';

/** Whether an amount shows at the tenth every change line rounds to. */
const shows = (amount: number): boolean => Math.round(amount * 10) !== 0;

/** A stat's Regen unit, by the holder's ledger key and the stat id. */
export type CalloutUnitOf = (holderId: string, statId: string) => RegenUnit;

// eslint-disable-next-line no-restricted-syntax -- a RegenUnit id
const HOURS: CalloutUnitOf = () => 'hours';

/** "+10 Max Health", "+12 Health", "-2 Health / h". A Regen change reads per `per`. */
function changeText(facet: StatFacet, amount: number, statName: string, per: RegenUnit): string {
  if (facet === 'regen') {
    const regen = regenAmountText(amount, per);
    switch (per) {
      case 'minutes': return i18n.t(($) => $.game.modifierCallout.regen.minutes, { amount: regen, stat: statName });
      case 'hours': return i18n.t(($) => $.game.modifierCallout.regen.hours, { amount: regen, stat: statName });
      case 'days': return i18n.t(($) => $.game.modifierCallout.regen.days, { amount: regen, stat: statName });
      case 'weeks': return i18n.t(($) => $.game.modifierCallout.regen.weeks, { amount: regen, stat: statName });
    }
  }
  const amounts = amountText(amount, 'value');
  if (facet === 'value') return i18n.t(($) => $.game.modifierCallout.value, { amount: amounts, stat: statName });
  return facet === 'max'
    ? i18n.t(($) => $.game.modifierCallout.max, { amount: amounts, stat: statName })
    : i18n.t(($) => $.game.modifierCallout.min, { amount: amounts, stat: statName });
}

/**
 * One callout per touched stat row from a commit's settle events, by `calloutRowKey`. A row's callout names the
 * cause applied last, with that cause's changes summed; `keyOf` gives each view a fresh key.
 */
export function calloutsOf(
  events: readonly EffectEvent[], resolve: (text: string) => string, keyOf: () => string, unitOf: CalloutUnitOf = HOURS,
): Map<string, ModifierCalloutView> {
  interface Cause { source: ModifierSource; statName: string; per: RegenUnit; amounts: Map<StatFacet, number> }
  const rows = new Map<string, Map<string, Cause>>();
  for (const event of events) {
    if (!callsOut(event)) continue;
    const row = calloutRowKey(event.holderId, event.statId);
    const causes = rows.get(row) ?? new Map<string, Cause>();
    const id = event.hidden ? HIDDEN_CAUSE : event.effectName;
    const cause = causes.get(id) ?? {
      source: event.hidden ? { name: null, hidden: true } : { name: event.effectName ? resolve(event.effectName) : null },
      statName: resolve(event.statName),
      per: unitOf(event.holderId, event.statId),
      amounts: new Map<StatFacet, number>(),
    };
    cause.amounts.set(event.facet, (cause.amounts.get(event.facet) ?? 0) + event.amount);
    // Re-inserted, so the cause applied last is last.
    causes.delete(id);
    causes.set(id, cause);
    rows.set(row, causes);
  }
  const out = new Map<string, ModifierCalloutView>();
  for (const [row, causes] of rows) {
    const last = [...causes.values()].reverse().find((cause) => [...cause.amounts.values()].some(shows));
    if (!last) continue;
    const change = facetOrder.flatMap((facet) => {
      const amount = last.amounts.get(facet) ?? 0;
      return shows(amount) ? [changeText(facet, amount, last.statName, last.per)] : [];
    }).join(', ');
    out.set(row, { key: keyOf(), source: last.source, change });
  }
  return out;
}

/** The callouts in view: what a stat row reads. */
type CalloutLookup = (holderId: string, statId: string) => ModifierCalloutView | null;

const NONE: CalloutLookup = () => null;
const ModifierCalloutsContext = React.createContext<CalloutLookup>(NONE);

export const ModifierCalloutsProvider = ModifierCalloutsContext.Provider;

/** The callout a stat row shows now, or null. */
export const useStatCallouts = (): CalloutLookup => React.useContext(ModifierCalloutsContext);

/**
 * The live game's callouts. `announce` takes a commit's settle events; the announcements of one synchronous run are
 * one commit. A callout stays for its fade, so a row that mounts within it still shows it.
 */
export function useModifierCalloutHost(resolve: (text: string) => string, unitOf: CalloutUnitOf = HOURS) {
  const unit = React.useRef(unitOf);
  unit.current = unitOf;
  const [shown, setShown] = React.useState<ReadonlyMap<string, ModifierCalloutView>>(new Map());
  const counter = React.useRef(0);
  const timers = React.useRef(new Set<ReturnType<typeof setTimeout>>());
  const batch = React.useRef<EffectEvent[] | null>(null);
  const mounted = useMountedRef();
  React.useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending) clearTimeout(timer);
      pending.clear();
    };
  }, []);
  const flush = React.useCallback(() => {
    const events = batch.current ?? [];
    batch.current = null;
    if (!mounted.current) return;
    const next = calloutsOf(events, resolve, () => `callout-${(counter.current += 1)}`, (holderId, statId) => unit.current(holderId, statId));
    if (!next.size) return;
    setShown((now) => new Map([...now, ...next]));
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      // A row a later commit took over keeps that callout.
      setShown((now) => new Map([...now].filter(([row, view]) => next.get(row)?.key !== view.key)));
    }, CALLOUT_MS);
    timers.current.add(timer);
  }, [resolve]);
  const announce = React.useCallback((events: readonly EffectEvent[]) => {
    if (!events.length) return;
    if (batch.current) {
      batch.current.push(...events);
      return;
    }
    batch.current = [...events];
    queueMicrotask(flush);
  }, [flush]);
  const lookup = React.useCallback<CalloutLookup>((holderId, statId) => shown.get(calloutRowKey(holderId, statId)) ?? null, [shown]);
  return { announce, lookup };
}
