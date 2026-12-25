/** The player's edit of a runtime item, from its popup. Pure. */
import { sameSlots, type ItemEditFacts, type ItemEditFields } from '@/lib/actionList';
import type { RuntimeItem, Slot } from '@/types';

/** What the popup's form saves: only the fields the player changed. `slotId` null = no slot. */
export interface RuntimeItemEdit {
  description?: string;
  slotId?: string | null;
}

/** The values an edit leaves, for each field it changed. `slotIds` is the whole Slot Rule list, empty for no slot. */
export interface RuntimeItemTarget {
  description?: string;
  slotIds?: string[];
}

/** Undone edits the player can redo, by `ActionItem.key`, the newest undo last. Session only, never saved. */
export type ItemRedos = Readonly<Record<string, readonly RuntimeItemTarget[]>>;

export const NO_ITEM_REDOS: ItemRedos = {};

/** `redos` with an undone edit's target values added. */
export const withUndoneEdit = (redos: ItemRedos, { item, description, slotIds }: ItemEditFacts): ItemRedos => ({
  ...redos,
  [item.key]: [...(redos[item.key] ?? []), { ...(description && { description: description.to }), ...(slotIds && { slotIds: slotIds.to }) }],
});

/** `items` with `next` in place of the item of its id. */
export const withRuntimeItem = (items: readonly RuntimeItem[], next: RuntimeItem): RuntimeItem[] =>
  items.map((r) => (r.id === next.id ? next : r));

/** An edited runtime item and the fields the edit changed. */
export interface EditedItem {
  item: RuntimeItem;
  fields: ItemEditFields;
}

/** The slot the form shows for `item`: its rule's first slot the world has. Null when none. */
export const editedSlotOf = (item: RuntimeItem, slots: readonly Slot[]): string | null =>
  item.slotRule?.slotIds.find((id) => slots.some((slot) => slot.id === id)) ?? null;

/**
 * `item` with `edit` saved over it, and the fields that changed. Null when none did. The Slot Rule changes only when
 * the player picked another slot than the form showed, so a rule of several slots survives a description edit.
 */
export function editRuntimeItem(item: RuntimeItem, { description, slotId }: RuntimeItemEdit, slots: readonly Slot[]): EditedItem | null {
  const picked = slotId !== undefined && slotId !== editedSlotOf(item, slots);
  return setRuntimeItem(item, { description, ...(picked && { slotIds: slotId ? [slotId] : [] }) });
}

/** `item` at `target`, and the fields that changed. Null when none did. */
export function setRuntimeItem(item: RuntimeItem, target: RuntimeItemTarget): EditedItem | null {
  const from = item.description?.trim() ?? '';
  const to = target.description?.trim() ?? from;
  const rewrote = from !== to;
  const slotIds = target.slotIds ?? [];
  const slotChanged = !!target.slotIds && !sameSlots(item.slotRule?.slotIds ?? [], slotIds);
  if (!rewrote && !slotChanged) return null;
  const { description, slotRule, ...rest } = item;
  const nextDescription = rewrote ? to : description;
  const nextRule = slotChanged ? (slotIds.length ? { mode: 'either' as const, slotIds } : undefined) : slotRule;
  return {
    item: { ...rest, ...(nextDescription && { description: nextDescription }), ...(nextRule && { slotRule: nextRule }) },
    fields: { ...(rewrote && { description: { from, to } }), ...(slotChanged && { slotIds: { from: slotRule?.slotIds ?? [], to: slotIds } }) },
  };
}
