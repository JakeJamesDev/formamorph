import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Redo2 } from 'lucide-react';
import { BlockedActionTip } from '@/components/BlockedActionTip';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, dialogTitleControl } from '@/components/ui/dialog';
import { ItemRowArt } from '@/components/ItemIconArt';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Meta } from '@/components/ui/typography';
import type { RuntimeItemEdit } from '@/lib/inventory/edit';
import type { ShownItemIcon } from '@/lib/itemIcons';
import { isLayeredPicture, type Picture } from '@/lib/layeredImages';
import { cn } from '@/lib/utils';
import { EntityCardBody, EntityDescription } from '../game/EntityCard';

/** The edit form of a runtime item. Its name has no field, since the Inventory pass matches on it. */
export interface ItemEditing {
  description: string;
  /** The slot the item fits. Null = none. */
  slotId: string | null;
  /** The slots the picker lists after None. Empty = no slot field. */
  slots: readonly { id: string; name: string }[];
  /** Why the slot can't change now. Null = it can. */
  slotLocked: string | null;
  /** Off while a turn runs and on a past page. */
  disabled: boolean;
  onSave: (edit: RuntimeItemEdit) => void;
  /** Puts the last undone edit back. `locked` says why it can't now. Null = nothing to redo. */
  redo: { locked: string | null; onRedo: () => void } | null;
}

// eslint-disable-next-line no-restricted-syntax -- a Select value id, not text
const NO_SLOT = 'none';
/** A slot's id can be any text, so its value is prefixed apart from None's. */
// eslint-disable-next-line no-restricted-syntax -- a Select value id, not text
const SLOT_PREFIX = 'slot:';

function ItemEditForm({ editing, onClose }: { editing: ItemEditing; onClose: () => void }) {
  const { t } = useTranslation(['game', 'shared']);
  const id = useId();
  // The describer can fill the description while the form is open, so a save sends only what the player changed.
  const [opened] = useState(editing);
  const [description, setDescription] = useState(opened.description);
  const [slotId, setSlotId] = useState(opened.slotId);
  const save = () => {
    editing.onSave({ ...(description !== opened.description && { description }), ...(slotId !== opened.slotId && { slotId }) });
    onClose();
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-description`}>{t(($) => $.game.itemModal.description)}</Label>
        <Textarea id={`${id}-description`} value={description} onChange={(e) => setDescription(e.target.value)} rows={4} autoFocus />
      </div>
      {editing.slots.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-slot`}>{t(($) => $.game.itemModal.slot)}</Label>
          <BlockedActionTip reason={editing.slotLocked}>
            <Select value={slotId === null ? NO_SLOT : SLOT_PREFIX + slotId} onValueChange={(v) => setSlotId(v === NO_SLOT ? null : v.slice(SLOT_PREFIX.length))} disabled={!!editing.slotLocked}>
              <SelectTrigger id={`${id}-slot`}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_SLOT}>{t(($) => $.game.itemModal.noSlot)}</SelectItem>
                {editing.slots.map((slot) => <SelectItem key={slot.id} value={SLOT_PREFIX + slot.id}>{slot.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </BlockedActionTip>
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onClose}>{t(($) => $.shared.buttons.cancel)}</Button>
        <Button size="sm" disabled={editing.disabled} onClick={save}>{t(($) => $.game.itemModal.save)}</Button>
      </div>
    </div>
  );
}

/** An Item Instance's popup: its image beside its description. `name`, `icon`, `image`, `description` and `facts` are what
 *  the player may see of the instance, so an unidentified instance stays on its unidentified face. */
export function ItemModal({ id, name, icon, image, description, facts, editing, isOpen, onOpenChange }: {
  id: string;
  name: string;
  /** The header draws only a catalog icon, since the body already draws the image. */
  icon: ShownItemIcon;
  image?: Picture;
  description: string;
  /** Short text beside the name: State, count, uses left. */
  facts: readonly string[];
  /** A runtime item's edit form. Absent = read-only. */
  editing?: ItemEditing;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation('game');
  const [formOpen, setFormOpen] = useState(false);
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        surface="item"
        aria-describedby={undefined}
        // With no picture, a short window holds the text. An editable item's window fits the whole form from the start.
        className={cn('flex flex-col', image ? 'sm:max-w-[800px] lg:max-w-[1040px] h-[90dvh]' : 'sm:max-w-[520px] h-[40dvh]', !image && editing && 'min-h-[min(23rem,90dvh)]')}
      >
        <DialogHeader className="flex-shrink-0">
          <div className="flex flex-wrap items-center justify-center gap-x-2 pr-8 sm:justify-start">
            {icon.kind === 'icon' && <span className={dialogTitleControl}><ItemRowArt shown={icon} /></span>}
            <DialogTitle>{name}</DialogTitle>
            {facts.map((fact) => <Meta key={fact}>{fact}</Meta>)}
          </div>
        </DialogHeader>
        {/* The entity's own gallery only tells the card a picture exists; `images` is what draws. */}
        <EntityCardBody entity={{ id, name, images: image ? [{ data: isLayeredPicture(image) ? image.canvas : image }] : undefined }} images={image ? [image] : undefined} sideBySide>
          {editing && formOpen ? <ItemEditForm editing={editing} onClose={() => setFormOpen(false)} /> : (
            <EntityDescription text={description} />
          )}
        </EntityCardBody>
        {/* Outside the body, so a redo that changes the description's height never moves the buttons. */}
        {editing && !formOpen && (
          <div className="flex flex-shrink-0 justify-end gap-1 px-4 pb-4">
            {editing.redo && (
              <div>
                <BlockedActionTip reason={editing.redo.locked}>
                  <Button variant="ghost" size="sm" disabled={editing.disabled || !!editing.redo.locked} onClick={editing.redo.onRedo}>
                    <Redo2 className="mr-1 h-4 w-4" aria-hidden /> {t(($) => $.game.itemModal.redo)}
                  </Button>
                </BlockedActionTip>
              </div>
            )}
            <Button variant="ghost" size="sm" disabled={editing.disabled} onClick={() => setFormOpen(true)}>
              <Pencil className="mr-1 h-4 w-4" aria-hidden /> {t(($) => $.game.itemModal.edit)}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
