/** The "Starting holders:" block of an item's page: who and where holds it at the start, World Options included. */
import { itemHoldings, type PlacingValue } from '@/lib/recordSources';
import type { Item } from '@/types';
import { numberedValue, onOffWord } from './optionFields';
import type { PageContext } from './pageContext';
import { holderName, placementFacts } from './startingItems';
import { cutList } from './usedBy';

const valueText = (value: PlacingValue): string => {
  if (typeof value === 'boolean') return onOffWord(value);
  return typeof value === 'string' ? value : numberedValue(value.place);
};

export function startingHoldersText({ id }: Item, page: PageContext): string {
  const holders = itemHoldings(id, page.world).flatMap(({ placement, option }) => {
    const { where } = placement;
    const holder = holderName(where, page);
    // A row whose holder is gone seeds nothing, so it gets no line.
    if (holder === undefined) return [];
    const lead = option && `World Option ${option.option.name}: ${valueText(option.value)}`;
    return [`${holder}: ${placementFacts(placement, where, page, lead)}`];
  });
  return `**Starting holders:**\n${cutList(holders) ?? 'Nothing holds it at the start.'}`;
}
