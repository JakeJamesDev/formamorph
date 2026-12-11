/** The player's edit of a runtime item, from its popup. Pure. */
import type { ItemEditFields } from '@/lib/actionList';
import type { RuntimeItem, Slot } from '@/types';

/** What the popup's form saves: only the fields the player changed. `slotId` null = no slot. */
export interface RuntimeItemEdit {
  description?: string;
  slotId?: string | null;
}

/** The slot the form shows for `item`: its rule's first slot the world has. Null when none. */
export const editedSlotOf = (item: RuntimeItem, slots: readonly Slot[]): string | null =>
  item.slotRule?.slotIds.find((id) => slots.some((slot) => slot.id === id)) ?? null;

/**
 * `item` with `edit` saved over it, and the fields that changed. Null when none did. The Slot Rule changes only when
 * the player picked another slot than the form showed, so a rule of several slots survives a description edit.
 */
export function editRuntimeItem(item: RuntimeItem, edit: RuntimeItemEdit, slots: readonly Slot[]): { item: RuntimeItem; fields: ItemEditFields } | null {
  const from = item.description?.trim() ?? '';
  const to = edit.description?.trim() ?? from;
  const rewrote = from !== to;
  const slotChanged = edit.slotId !== undefined && edit.slotId !== editedSlotOf(item, slots);
  if (!rewrote && !slotChanged) return null;
  const slotIds = edit.slotId ? [edit.slotId] : [];
  const { description, slotRule, ...rest } = item;
  const nextDescription = rewrote ? to : description;
  const nextRule = slotChanged ? (slotIds.length ? { mode: 'either' as const, slotIds } : undefined) : slotRule;
  return {
    item: { ...rest, ...(nextDescription && { description: nextDescription }), ...(nextRule && { slotRule: nextRule }) },
    fields: { ...(rewrote && { description: { from, to } }), ...(slotChanged && { slotIds: { from: slotRule?.slotIds ?? [], to: slotIds } }) },
  };
}
