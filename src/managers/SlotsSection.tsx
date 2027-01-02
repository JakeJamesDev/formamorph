import { useEffect, useState } from 'react';
import { type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { Button } from '@/components/ui/button';
import { EditorRow, EditorRowList } from '@/components/EditorRow';
import { EditorDndContext, StableSortableContext } from '@/components/dnd/EditorDndContext';
import { Label } from '@/components/ui/label';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { WorldInput } from '@/components/editor/WorldField';
import { fieldFrame } from '@/lib/historyField';
import { slotUsedBy } from '@/lib/bodies';
import { clearEquipmentReveal, useEquipmentReveal } from '@/lib/equipmentReveal';
import { useLanding } from '@/lib/surface/useLanding';
import { dragStyle, droppedMove } from '@/lib/sortableDrag';
import { randomUUID } from '@/lib/uuid';
import type { Slot } from '@/types';
import { useRenameField } from '@/lib/useCodeRename';
import { statCodeName } from '@/lib/statCodeNames';

const slotRow = (id: string): HTMLElement | null =>
  [...document.querySelectorAll<HTMLElement>('[data-slot-id]')].find((row) => row.dataset.slotId === id) ?? null;

/** The world's equipment slots, by name and in order. Each Body gives a slot its capacity. */
const SlotsSection = () => {
  const { t } = useTranslation(['editor', 'shared']);
  const slots = useAuthoredWorld('slots');
  const items = useAuthoredWorld('items');
  const bodies = useAuthoredWorld('bodies');
  const { setSlots, updateSlot, removeSlot } = useWorldActions();
  const [pending, setPending] = useState<{ slot: Slot; text: string } | null>(null);
  const reveal = useEquipmentReveal();
  const land = useLanding(slotRow);
  useEffect(() => {
    if (reveal?.kind !== 'equipSlot') return;
    if (!reveal.keepFocus) land(reveal.id);
    clearEquipmentReveal();
  }, [reveal, land]);

  const add = () => setSlots([...slots, { id: randomUUID(), name: i18n.t(($) => $.editor.slotsSection.newSlotName) }]);
  // A slot nothing uses goes at once; one in use asks first (Q25).
  const askRemove = (slot: Slot) => {
    const text = slotUsedBy(items, bodies, slot.id);
    if (text) setPending({ slot, text });
    else removeSlot(slot.id);
  };
  const onDragEnd = (event: DragEndEvent) => {
    const move = droppedMove(slots, event);
    if (move) setSlots(arrayMove(slots, ...move));
  };

  return (
    <div
      className="space-y-2"
      // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
      {...fieldFrame('slots')}
    >
      <Label id="world-slots-label">{t(($) => $.editor.slotsSection.slots)}</Label>
      {slots.length > 0 && (
        <EditorDndContext onDragEnd={onDragEnd}>
          <StableSortableContext items={slots} strategy={verticalListSortingStrategy}>
            <EditorRowList aria-labelledby="world-slots-label">
              {slots.map((slot) => (
                <SortableSlot key={slot.id} slot={slot} slots={slots} onRename={(name) => updateSlot({ ...slot, name })} onRemove={() => askRemove(slot)} />
              ))}
            </EditorRowList>
          </StableSortableContext>
        </EditorDndContext>
      )}
      <Button variant="outline" size="sm" onClick={add}>
        <Plus className="mr-1 h-4 w-4" aria-hidden />{t(($) => $.editor.slotsSection.addSlot)}
      </Button>
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(open) => { if (!open) setPending(null); }}
        title={pending?.slot.name ? t(($) => $.editor.slotsSection.deleteTitle, { name: pending.slot.name }) : t(($) => $.editor.slotsSection.deleteTitleUnnamed)}
        description={pending?.text ?? ''}
        confirmLabel={t(($) => $.shared.buttons.delete)}
        destructive
        onConfirm={() => {
          if (pending) removeSlot(pending.slot.id);
          setPending(null);
        }}
      />
    </div>
  );
};

/** One slot: a grip, its name field and Delete. */
function SortableSlot({ slot, slots, onRename, onRemove }: { slot: Slot; slots: readonly Slot[]; onRename: (name: string) => void; onRemove: () => void }) {
  const { t } = useTranslation('editor');
  const { attributes, listeners, setNodeRef, ...drag } = useSortable({ id: slot.id });
  const placeholders = useDerivedWorld('allPlaceholders');
  const rename = useRenameField({
    root: 'slots', value: slot.name, siblings: slots, ownId: slot.id, codeNameOf: (name) => statCodeName(name, placeholders),
  });
  return (
    // The node holds the id a code card's Open lands on.
    <div ref={setNodeRef} style={dragStyle(drag)} data-slot-id={slot.id}>
      <EditorRow
        gripProps={{ ...attributes, ...listeners }}
        selected={false}
        onSelect={() => undefined}
        label={<WorldInput aria-label={t(($) => $.editor.slotsSection.slotName)} className="h-8" value={slot.name} onChange={(e) => onRename(e.target.value)}
          onFocus={rename.onFocus} onBlur={rename.onBlur} onKeyDown={(e) => { if (e.key === 'Enter') rename.onSubmit(); }} />}
        actions={[{
          icon: <X className="h-4 w-4" />,
          destructive: true,
          title: slot.name ? t(($) => $.editor.slotsSection.deleteSlot, { name: slot.name }) : t(($) => $.editor.slotsSection.deleteSlotUnnamed),
          onClick: onRemove,
        }]}
      />
    </div>
  );
}

export default SlotsSection;
