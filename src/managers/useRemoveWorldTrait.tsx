import { useRef, type ReactNode } from 'react';
import { useTraitStore } from '@/contexts/TraitStoreContext';
import { linksTo, removeBlueprints } from '@/lib/traitLinks';
import { groupHoldsItems } from '@/lib/traitTree';
import { RemoveWorldTraitDialog, type PendingTraitRemoval } from './RemoveWorldTraitDialog';

/** Delete a world trait or group. Its links go with it, so a linked one asks first, naming the count. A
 *  non-empty Blueprints group asks too, saying which links it detaches and which traits reach the player. */
export function useRemoveWorldTrait(): { ask: (id: string, isGroup: boolean) => void; dialog: ReactNode } {
  const { traits, traitGroups, entities, removeTrait, removeTraitGroup } = useTraitStore();
  const open = useRef<(pending: PendingTraitRemoval) => void>(null);
  const ask = (id: string, isGroup: boolean) => {
    const group = isGroup ? traitGroups.find((g) => g.id === id) : undefined;
    const blueprints = group?.system === 'blueprints' && groupHoldsItems({ traits, traitGroups }, id)
      ? removeBlueprints({ traits, traitGroups }, entities)
      : null;
    const links = blueprints ? 0 : linksTo(entities, id);
    const name = (group ?? traits.find((t) => t.id === id))?.name ?? '';
    if (links || blueprints) open.current?.({ id, name, isGroup, links, blueprints });
    else if (isGroup) removeTraitGroup(id);
    else removeTrait(id);
  };
  return { ask, dialog: <RemoveWorldTraitDialog handle={open} /> };
}
