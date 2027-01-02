import { useId } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { type DragEndEvent } from '@dnd-kit/core';
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus, X } from 'lucide-react';
import { useAuthoredWorld, useDerivedWorld } from '@/contexts/authoredWorldStore';
import { Label } from '@/components/ui/label';
import { Hint } from '@/components/ui/typography';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EditorRow, EditorRowList } from '@/components/EditorRow';
import { EditorDndContext, StableSortableContext } from '@/components/dnd/EditorDndContext';
import { fieldFrame } from '@/lib/historyField';
import { labelPlaceholders } from '@/lib/placementLetters';
import { dragStyle, droppedMove } from '@/lib/sortableDrag';
import { cn } from '@/lib/utils';
import type { Item, SlotRule } from '@/types';

const LIST_MODIFIERS = [restrictToVerticalAxis, restrictToParentElement];

/** The slots an item equips into, in the order it tries them, and at 2 or more whether it takes one or all (Q36). */
export function ItemSlotRuleField({ item, apply }: { item: Item; apply: (patch: Partial<Item>) => void }) {
  const { t } = useTranslation('editor');
  const slots = useAuthoredWorld('slots');
  const placeholders = useDerivedWorld('allPlaceholders');
  const labelId = useId();
  const rule = item.slotRule;
  const slotIds = rule?.slotIds ?? [];
  /** A slot's name as the author reads it, or null when it has none. */
  const nameOf = (slotId: string): string | null => labelPlaceholders(slots.find((s) => s.id === slotId)?.name ?? '', placeholders) || null;
  const itemName = labelPlaceholders(item.name, placeholders);
  const open = slots.filter((s) => !slotIds.includes(s.id));
  const rows = slotIds.map((id) => ({ id }));
  const write = (next: string[], mode?: SlotRule['mode']) =>
    apply({ slotRule: next.length ? { mode: mode ?? rule?.mode ?? 'either', slotIds: next } : undefined });
  const onDragEnd = (event: DragEndEvent) => {
    const move = droppedMove(rows, event);
    if (move) write(arrayMove(slotIds, ...move));
  };

  return (
    <div className="space-y-2" {...fieldFrame('slotRule')}>
      <Label id={labelId}>{t(($) => $.editor.itemSlotRuleField.slots)}</Label>
      {!slots.length && <Hint><Trans t={t} i18nKey={($) => $.editor.itemSlotRuleField.addSlotsIn} components={{ b: <b /> }} /></Hint>}
      {slotIds.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <Select value={rule?.mode ?? 'either'} onValueChange={(mode) => write(slotIds, mode === 'all' ? 'all' : 'either')}>
            <SelectTrigger className="w-48" aria-label={t(($) => $.editor.itemSlotRuleField.slotMode)}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="either">{t(($) => $.editor.itemSlotRuleField.eitherOf)}</SelectItem>
              <SelectItem value="all">{t(($) => $.editor.itemSlotRuleField.allOf)}</SelectItem>
            </SelectContent>
          </Select>
          {/* Both lines share one cell, so the slots below keep their place. */}
          <div className="grid">
            <Hint className={cn('col-start-1 row-start-1', rule?.mode === 'all' && 'invisible')}>{t(($) => $.editor.itemSlotRuleField.eitherHint)}</Hint>
            <Hint className={cn('col-start-1 row-start-1', rule?.mode !== 'all' && 'invisible')}>{t(($) => $.editor.itemSlotRuleField.allHint)}</Hint>
          </div>
        </div>
      )}
      {slotIds.length > 0 && (
        <EditorDndContext modifiers={LIST_MODIFIERS} onDragEnd={onDragEnd}>
          <StableSortableContext items={rows} strategy={verticalListSortingStrategy}>
            <EditorRowList className="min-w-0" aria-labelledby={labelId}>
              {rows.map(({ id }) => (
                <SlotRow
                  key={id}
                  id={id}
                  name={nameOf(id)}
                  itemName={itemName}
                  onRemove={() => write(slotIds.filter((slotId) => slotId !== id))}
                />
              ))}
            </EditorRowList>
          </StableSortableContext>
        </EditorDndContext>
      )}
      {open.length > 0 && (
        <Select value="" onValueChange={(slotId) => write([...slotIds, slotId])}>
          <SelectTrigger className="h-8 w-auto gap-1 text-label" aria-label={t(($) => $.editor.itemSlotRuleField.addSlotTo, { item: itemName })}>
            <Plus className="h-4 w-4" aria-hidden />
            <SelectValue placeholder={t(($) => $.editor.itemSlotRuleField.addSlot)} />
          </SelectTrigger>
          <SelectContent>
            {open.map((s) => <SelectItem key={s.id} value={s.id}>{nameOf(s.id) ?? t(($) => $.editor.itemSlotRuleField.unnamedSlot)}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}

/** One slot of the rule: a grip to reorder it, and Remove. */
function SlotRow({ id, name, itemName, onRemove }: { id: string; name: string | null; itemName: string; onRemove: () => void }) {
  const { t } = useTranslation('editor');
  const { attributes, listeners, setNodeRef, ...drag } = useSortable({ id });
  return (
    <EditorRow
      setNodeRef={setNodeRef}
      style={dragStyle(drag)}
      gripProps={{ ...attributes, ...listeners }}
      selected={false}
      onSelect={() => undefined}
      label={name ?? t(($) => $.editor.itemSlotRuleField.unnamedSlot)}
      actions={[{ icon: <X className="h-4 w-4" />, destructive: true, title: name !== null
        ? t(($) => $.editor.itemSlotRuleField.removeFrom, { name, item: itemName })
        : t(($) => $.editor.itemSlotRuleField.removeUnnamedFrom, { item: itemName }), onClick: onRemove }]}
    />
  );
}
