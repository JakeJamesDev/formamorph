import { useId } from 'react';
import { useGameData } from '@/contexts/GameDataContext';
import { ItemIconPicker } from '@/components/ItemIconPicker';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { fieldFrame } from '@/lib/historyField';
import { deriveItemIcon, itemSlotNames } from '@/lib/itemIcons';
import { labelPlaceholders } from '@/lib/placementLetters';
import type { Item } from '@/types';

/** The ⓘ body beside Icon. */
export const ITEM_ICON_INFO = `Picks what the **Inventory** tab shows for this item

- **Auto** picks an icon from the item's name, then its slots
- **None** shows the item's image, if it has one`;

/** What an item shows on the doll and in rows. Auto stores nothing, so picking it removes the value. */
export function ItemIconField({ item, apply }: { item: Item; apply: (patch: Partial<Item>) => void }) {
  const { slots, placeholders } = useGameData();
  const labelId = useId();
  const withLabels = (text: string) => labelPlaceholders(text, placeholders);
  return (
    <div className="space-y-2" {...fieldFrame('icon')}>
      <InfoLabel id={labelId} field="Icon" info={ITEM_ICON_INFO} />
      <ItemIconPicker
        value={item.icon}
        derivedId={deriveItemIcon(withLabels(item.name), itemSlotNames(item, slots, withLabels))}
        onPick={(icon) => apply({ icon })}
        labelId={labelId}
      />
    </div>
  );
}
