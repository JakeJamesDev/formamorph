import { itemsOf } from '@/lib/currency';
import { usedByText, type UsedBy } from '@/lib/usedByText';
import type { Currency, Entity, Item, Stat } from '@/types';

/** Every stat id a Currency can name: the world's stats and each entity's own. */
export const statIdsOf = (stats: readonly Stat[], entities: readonly Entity[]): Set<string> =>
  new Set([...stats.map((stat) => stat.id), ...entities.flatMap((entity) => (entity.stats ?? []).map((stat) => stat.id))]);

/** The ids in `before` that `after` lacks. */
export const goneIds = (before: ReadonlySet<string>, after: ReadonlySet<string>): Set<string> =>
  new Set([...before].filter((id) => !after.has(id)));

/** The stat ids a delete takes away: those of the world as it stands that the next lists lack. */
export const lostStatIds = (
  now: { stats: readonly Stat[]; entities: readonly Entity[] }, next: { stats: readonly Stat[]; entities: readonly Entity[] },
): Set<string> => goneIds(statIdsOf(now.stats, now.entities), statIdsOf(next.stats, next.entities));

/** The Currencies backed by a stat in `ids`. */
export const currenciesBackedBy = (currencies: readonly Currency[], ids: ReadonlySet<string>): Currency[] =>
  currencies.filter((currency) => currency.backing.kind === 'stat' && ids.has(currency.backing.statId));

/** `currencies` with every one backed by a stat in `ids` made name only. The same list when none is. */
export function withoutBackingStats(currencies: Currency[], ids: ReadonlySet<string>): Currency[] {
  if (ids.size === 0 || currenciesBackedBy(currencies, ids).length === 0) return currencies;
  return currencies.map((currency) => (
    currency.backing.kind === 'stat' && ids.has(currency.backing.statId) ? { ...currency, backing: { kind: 'name' } } : currency
  ));
}

/** The Currencies with a Currency Item row for the item. */
export const currenciesWithItem = (currencies: readonly Currency[], itemId: string): Currency[] =>
  currencies.filter((currency) => itemsOf(currency).some((row) => row.itemId === itemId));

/**
 * `currencies` without the item's Currency Item rows. A Currency that loses its last row becomes name only; one that keeps
 * rows stays Items-backed, even when the base Item is the row that went. The same list when none holds the item.
 */
export function withoutCurrencyItem(currencies: Currency[], itemId: string): Currency[] {
  if (currenciesWithItem(currencies, itemId).length === 0) return currencies;
  return currencies.map((currency) => {
    if (currency.backing.kind !== 'items' || !currency.backing.items.some((row) => row.itemId === itemId)) return currency;
    const kept = currency.backing.items.filter((row) => row.itemId !== itemId);
    return { ...currency, backing: kept.length > 0 ? { kind: 'items', items: kept } : { kind: 'name' } };
  });
}

/** How many items are priced in the Currency. */
export const itemsPricedIn = (items: readonly Item[], currencyId: string): number =>
  items.filter((item) => item.currencyId === currencyId).length;

/** `items` with the Currency cleared. Values stay. The same list when none is priced in it. */
export function withoutCurrencyRefs(items: Item[], currencyId: string): Item[] {
  if (itemsPricedIn(items, currencyId) === 0) return items;
  return items.map((item) => {
    if (item.currencyId !== currencyId) return item;
    const { currencyId: _drop, ...rest } = item;
    return rest;
  });
}

/** The names of the Currencies that deleting the stats in `ids` makes Name Only, as `label` shows them. */
export const backingStatNames = (
  currencies: readonly Currency[], ids: ReadonlySet<string>, label: (name: string) => string,
): string[] => currenciesBackedBy(currencies, ids).map((currency) => label(currency.name));

/** What deleting an item that is a Currency Item does to its Currencies: Name Only when it is each one's last
 *  item, else its row goes. No names when it is none. */
export const currencyItemUses = (currencies: readonly Currency[], itemId: string, label: (name: string) => string): UsedBy => {
  const held = currenciesWithItem(currencies, itemId);
  const names = held.map((currency) => label(currency.name));
  const lastItem = held.length > 0 && held.every((currency) => itemsOf(currency).length === 1);
  return lastItem ? { kind: 'nameOnly', names } : { kind: 'itemRow', names };
};

/** The confirm line for deleting a Currency: the items that lose their Currency. Null when none does. */
export const currencyUsedBy = (items: readonly Item[], currencyId: string): string | null =>
  usedByText({ kind: 'currency', items: itemsPricedIn(items, currencyId) });
