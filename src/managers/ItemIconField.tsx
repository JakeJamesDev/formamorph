import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { useAuthoredWorld, useDerivedWorld } from '@/contexts/authoredWorldStore';
import { ItemIconPicker } from '@/components/ItemIconPicker';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { fieldFrame } from '@/lib/historyField';
import { deriveItemIcon, itemSlotNames } from '@/lib/itemIcons';
import { labelPlaceholders } from '@/lib/placementLetters';
import type { Item } from '@/types';

/** The ⓘ body beside Icon. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const itemIconInfo = (): string => i18n.t(($) => $.editor.itemIconField.itemIconInfo);

/** What an item shows on the doll and in rows. Auto stores nothing, so picking it removes the value. */
export function ItemIconField({ item, apply }: { item: Item; apply: (patch: Partial<Item>) => void }) {
  const { t } = useTranslation('editor');
  const slots = useAuthoredWorld('slots');
  const placeholders = useDerivedWorld('allPlaceholders');
  const labelId = useId();
  const withLabels = (text: string) => labelPlaceholders(text, placeholders);
  return (
    // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
    <div className="space-y-2" {...fieldFrame('icon')}>
      <InfoLabel id={labelId} field={t(($) => $.editor.itemIconField.icon)} info={itemIconInfo()} />
      <ItemIconPicker
        value={item.icon}
        derivedId={deriveItemIcon(withLabels(item.name), itemSlotNames(item, slots, withLabels))}
        onPick={(icon) => apply({ icon })}
        labelId={labelId}
      />
    </div>
  );
}
