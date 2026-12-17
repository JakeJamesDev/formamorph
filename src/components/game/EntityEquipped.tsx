import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { useGameDataOptional } from '@/contexts/GameDataContext';
import { ItemRowArt } from '@/components/ItemIconArt';
import { Meta } from '@/components/ui/typography';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { visibleItemImage } from '@/lib/imageVisibility';
import { instanceWorthFacts } from '@/lib/currency';
import { instanceItemIcon } from '@/lib/itemIcons';
import { instanceDescription, instanceFacts, instanceName, occupiedSlots, slotRuleOf } from '@/lib/items';
import { visibleWorn } from '@/lib/inventory';
import { playsAs } from '@/lib/owners';
import { usePlaceholderResolver } from '@/lib/usePlaceholderResolver';
import { useViewedGateInput } from '@/lib/useViewedGateInput';
import { useViewedMediaOverrides } from '@/lib/useMediaOverrides';
import type { Entity, ItemInstance } from '@/types';
import { ItemModal } from '../modals/ItemModal';
import { PanelSubheader } from './PanelOwnerCard';
import { useRuntimeItemEditing, type ItemEditSettle } from './useRuntimeItemEditing';
import { useViewed } from '@/contexts/usePlayView';

/**
 * An entity's visible equipped items, each under its slot (Q31, Q116), each opening its popup. Carried and
 * hidden Item Instances stay private. Draws nothing when the entity wears nothing the player can see. `settle`
 * lists a runtime item's edits, as the Inventory tab's popup does.
 */
export function EntityEquipped({ entity, settle }: { entity: Entity; settle?: ItemEditSettle }) {
  const { t } = useTranslation('play');
  const viewItemInstances = useViewed('itemInstances');
  const personaRef = usePlaythroughSlice('personaRef');
  const runtimeItems = usePlaythroughSlice('runtimeItems');
  const data = useGameDataOptional();
  const resolveText = usePlaceholderResolver();
  const gateInput = useViewedGateInput();
  const overrides = useViewedMediaOverrides();
  const editingOf = useRuntimeItemEditing(settle);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const worn = visibleWorn(viewItemInstances, playsAs(entity, personaRef) ? { kind: 'you' } : { kind: 'entity', id: entity.id });
  if (worn.length === 0) return null;
  const slotName = (slotId: string) => resolveText(data?.slots?.find((s) => s.id === slotId)?.name ?? '');
  const itemOf = ({ item: ref }: ItemInstance) => (ref.kind === 'item' ? data?.items?.find((i) => i.id === ref.itemId) : undefined);
  const ruleOf = (instance: ItemInstance) => ({ slotRule: slotRuleOf(instance.item, data?.items ?? [], runtimeItems) });
  const nameOf = (instance: ItemInstance) => instanceName(instance, data?.items ?? [], runtimeItems, resolveText);
  const imageOf = (instance: ItemInstance) => {
    const item = itemOf(instance);
    return item && visibleItemImage(item, instance, gateInput, data?.worldOverview.mediaList, overrides.itemPicture(instance.id));
  };
  const shownIconOf = (instance: ItemInstance) =>
    instanceItemIcon(instance, { icon: itemOf(instance)?.icon, ...ruleOf(instance) }, { name: nameOf(instance), slots: data?.slots ?? [], readText: resolveText, image: imageOf(instance) });
  // An instance that left the entity closes its popup.
  const viewing = worn.find((instance) => instance.id === viewingId);
  const viewingItem = viewing && itemOf(viewing);
  return (
    <section aria-label={t(($) => $.play.equipped.title)} className="flex flex-col">
      <PanelSubheader>{t(($) => $.play.equipped.title)}</PanelSubheader>
      <ul>
        {worn.map((instance) => (
          <li key={instance.id} className="relative flex items-center gap-2 rounded-md hover:bg-secondary/60">
            <ItemRowArt shown={shownIconOf(instance)} />
            {/* The name's button covers the row, so the art and the slot open the popup too. */}
            <button
              type="button"
              onClick={() => setViewingId(instance.id)}
              className="rounded-sm text-left after:absolute after:inset-0 after:rounded-md focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
            >
              {nameOf(instance)}
            </button>
            <Meta>{occupiedSlots(instance, ruleOf(instance)).map(slotName).join(' + ')}</Meta>
          </li>
        ))}
      </ul>
      {viewing && (
        <ItemModal
          id={viewing.id}
          name={nameOf(viewing)}
          icon={shownIconOf(viewing)}
          image={imageOf(viewing)}
          description={instanceDescription(viewing, data?.items ?? [], runtimeItems, resolveText)}
          facts={[...instanceFacts(viewing, viewingItem), ...instanceWorthFacts(viewing, viewingItem, data?.currencies ?? [], resolveText, data?.items ?? [])]}
          editing={editingOf(viewing)}
          isOpen
          onOpenChange={(open) => { if (!open) setViewingId(null); }}
        />
      )}
    </section>
  );
}
