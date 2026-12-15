/** The "Starting holders:" block of an item's page: who and where holds it at the start, World Options included. */
import type { Item, Placement, WorldOption } from '@/types';
import { onOffWord, valueName } from './optionFields';
import type { PageContext } from './pageContext';
import { holderName, placementFacts } from './startingItems';
import { cutList } from './usedBy';

/** Each value or state of an Option that places items, with the editor's word for it. */
function placingValues(option: WorldOption): { value: string; placements: readonly Placement[] }[] {
  if (option.type === 'choice') {
    return option.values.map((value) => ({ value: valueName(value, option.values), placements: value.placements ?? [] }));
  }
  if (option.type !== 'boolean') return [];
  return [
    { value: onOffWord(true), placements: option.onPlacements ?? [] },
    { value: onOffWord(false), placements: option.offPlacements ?? [] },
  ];
}

export function startingHoldersText({ id }: Item, page: PageContext): string {
  const { world } = page;
  // A row whose holder is gone seeds nothing, so it gets no line.
  const lines = (placements: readonly Placement[], lead?: string): string[] => placements
    .filter((placement) => placement.source.itemId === id)
    .flatMap((placement) => {
      const { where } = placement;
      const holder = holderName(where, page);
      return holder === undefined ? [] : [`${holder}: ${placementFacts(placement, where, page, lead)}`];
    });
  const holders = [
    ...lines(world.placements ?? []),
    ...(world.options ?? []).flatMap((option) =>
      placingValues(option).flatMap(({ value, placements }) => lines(placements, `World Option ${option.name}: ${value}`))),
  ];
  return `**Starting holders:**\n${cutList(holders) ?? 'Nothing holds it at the start.'}`;
}
