import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameDataOptional } from '@/contexts/GameDataContext';
import {usePlaythroughStore} from '@/contexts/GameplayContext';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { formatList } from '@/i18n/formatLocale';
import { actionItemKey, type ItemEditFacts } from '@/lib/actionList';
import { itemEditHandler } from '@/lib/actionListHandlers';
import { editedSlotOf, editRuntimeItem, setRuntimeItem, withRuntimeItem, type EditedItem, type RuntimeItemEdit } from '@/lib/inventory/edit';
import { usePlaceholderResolver } from '@/lib/usePlaceholderResolver';
import { usePresence } from '@/lib/usePresence';
import type { ItemInstance } from '@/types';
import type { ItemEditing } from '../modals/ItemModal';
import type { InventoryPanelSettle } from './useInventoryPanel';
import { usePlayPage } from '@/contexts/usePlayView';

/** The part of the live game's settle an edit needs: where it lists, and whether item scripts still run. */
export type ItemEditSettle = Pick<InventoryPanelSettle, 'act' | 'busy'>;

/**
 * The popup's edit form for a runtime item, by any Item Instance of it; undefined for an authored item. A save changes
 * the runtime item, so every instance shows it, and lists on the Action List. Without `settle`, the edit applies unlisted.
 */
export function useRuntimeItemEditing(settle?: ItemEditSettle): (instance: ItemInstance) => ItemEditing | undefined {
  const { t } = useTranslation('play');
  const data = useGameDataOptional();
  const { isViewingPast } = usePlayPage();
  const runtimeItems = usePlaythroughSlice('runtimeItems');
  const itemRedos = usePlaythroughSlice('itemRedos');
  const itemInstances = usePlaythroughSlice('itemInstances');
  const isWaitingForAI = usePlaythroughSlice('isWaitingForAI');
  const { runtimeItems: setRuntimeItems, itemRedos: setItemRedos } = usePlaythroughStore().setters;
  const { byId } = usePresence();
  const resolveText = usePlaceholderResolver();
  const slots = data?.slots;
  const hasBodies = !!data?.bodies?.length;
  const act = settle?.act;
  const disabled = isWaitingForAI || isViewingPast || !!settle?.busy;

  return useCallback((instance: ItemInstance): ItemEditing | undefined => {
    const ref = instance.item;
    if (ref.kind !== 'runtime') return undefined;
    const item = runtimeItems.find((r) => r.id === ref.runtimeItemId);
    if (!item) return undefined;
    const worn = itemInstances.filter((c) => c.equipped && c.item.kind === 'runtime' && c.item.runtimeItemId === item.id);
    // A hidden instance, or a stranger with no label, locks the slot unnamed.
    const names = [...new Set(worn.flatMap(({ visibility, where }) => {
      if (visibility !== 'visible') return [];
      if (where.kind === 'you') return [t(($) => $.play.itemEdit.you)];
      return (where.kind === 'entity' && byId.get(where.id)?.label) || [];
    }))];
    const slotLocked = !worn.length ? null
      : names.length ? t(($) => $.play.itemEdit.slotLockedBy, { names: formatList(names) }) : t(($) => $.play.itemEdit.slotLocked);
    const worldSlots = slots ?? [];
    const key = actionItemKey(ref);
    /** Lands the edit, listed when there is an Action List. False when the Action List did not take it. */
    const commit = (edited: EditedItem) => {
      const facts: ItemEditFacts = { kind: 'edit', item: { key, name: item.name }, ...edited.fields };
      if (act) {
        const outcome = act(facts);
        return outcome === 'landed' || outcome === 'queued';
      }
      itemEditHandler({
        items: () => runtimeItems,
        replace: (next) => setRuntimeItems((now) => withRuntimeItem(now, next)),
        undone: () => {},
      }).land(facts);
      return true;
    };
    const onSave = ({ description, slotId }: RuntimeItemEdit) => {
      if (disabled) return;
      const edited = editRuntimeItem(item, { description, ...(!slotLocked && { slotId }) }, worldSlots);
      if (!edited || !commit(edited)) return;
      setItemRedos(({ [key]: _replaced, ...rest }) => rest);
    };
    const undone = itemRedos[key]?.at(-1);
    const redoLocked = undone?.slotIds ? slotLocked : null;
    const onRedo = () => {
      if (!undone || disabled || redoLocked) return;
      const edited = setRuntimeItem(item, undone);
      // A redo that changes nothing still leaves the stack (Q16).
      if (edited && !commit(edited)) return;
      setItemRedos((now) => ({ ...now, [key]: (now[key] ?? []).slice(0, -1) }));
    };
    return {
      description: item.description ?? '', slotId: editedSlotOf(item, worldSlots), slotLocked, disabled, onSave,
      redo: undone ? { locked: redoLocked, onRedo } : null,
      // With no Bodies, no owner has a slot to equip in.
      slots: hasBodies ? worldSlots.map((slot) => ({ id: slot.id, name: resolveText(slot.name) })) : [],
    };
  }, [runtimeItems, setRuntimeItems, itemRedos, setItemRedos, itemInstances, byId, slots, hasBodies, act, disabled, resolveText, t]);
}
