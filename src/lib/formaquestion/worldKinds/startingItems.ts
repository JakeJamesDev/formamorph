/** The starting items placed at one place, as its owner's page lists them. */
import { placementsAt } from '@/lib/items';
import type { Placement, PlacementWhere } from '@/types';
import { UNNAMED_SLOT_LABEL } from './itemFields';
import type { PageContext } from './pageContext';

// The row's name for an item with none; a test pins it to the English catalog.
export const UNNAMED_ITEM_LABEL = 'Unnamed Item';

/** Who or where a row places the item with: "You", an entity's or a location's name. Undefined when it is gone. */
export const holderName = (where: PlacementWhere, { world }: PageContext): string | undefined => (where.kind === 'you' ? 'You'
  : (where.kind === 'entity' ? world.entities : world.locations).find((host) => host.id === where.id)?.name);

/** "count", then `lead`, Hidden, Equipped and the chosen slot when set. A location's row never equips. */
export function placementFacts({ source, quantity, hidden, equipped, slotId }: Placement, where: PlacementWhere, page: PageContext, lead?: string): string {
  const item = page.world.items?.find((candidate) => candidate.id === source.itemId);
  const worn = equipped && where.kind !== 'location' && !!item?.slotRule;
  // The row offers a slot only under an Either of rule with a choice.
  const rule = item?.slotRule;
  const slot = worn && slotId && rule?.mode === 'either' && rule.slotIds.length >= 2 && rule.slotIds.includes(slotId)
    ? page.world.slots?.find((candidate) => candidate.id === slotId)?.name || UNNAMED_SLOT_LABEL : undefined;
  const marks = [lead, hidden && 'Hidden', worn && 'Equipped', slot && `Slot: ${slot}`].filter(Boolean).join(', ');
  return `${quantity}${marks ? ` (${marks})` : ''}`;
}

/** An owner's line for one item: "Name: count (marks)". */
export function placementLine(placement: Placement, where: PlacementWhere, page: PageContext, lead?: string): string {
  const item = page.world.items?.find((candidate) => candidate.id === placement.source.itemId);
  return `${item?.name || UNNAMED_ITEM_LABEL}: ${placementFacts(placement, where, page, lead)}`;
}

export function startingItemsText(where: PlacementWhere, page: PageContext): string {
  const placed = placementsAt(page.world.placements ?? [], where);
  return `**Starting Items:**${placed.length ? placed.map((placement) => `\n- ${placementLine(placement, where, page)}`).join('') : ' none'}`;
}
