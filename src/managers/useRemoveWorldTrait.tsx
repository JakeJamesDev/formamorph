import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { useTraitStore } from '@/contexts/TraitStoreContext';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { labelPlaceholders } from '@/lib/placementLetters';
import { linksTo, removeBlueprints, type BlueprintsRemoval } from '@/lib/traitLinks';
import { groupHoldsItems } from '@/lib/traitTree';
import { usedByText } from '@/lib/usedByText';

/** What removing Blueprints does: the detached links, and the items that move up. */
function blueprintsLine(removal: BlueprintsRemoval): string {
  const { detached, movedUp } = removal;
  const lines = [
    detached === 1 ? i18n.t(($) => $.editor.useRemoveWorldTrait.detachedOne)
      : detached ? i18n.t(($) => $.editor.useRemoveWorldTrait.detachedMany, { count: detached }) : '',
    !movedUp ? '' : detached ? i18n.t(($) => $.editor.useRemoveWorldTrait.otherTraitsMoveUp)
      : i18n.t(($) => $.editor.useRemoveWorldTrait.traitsMoveUp),
  ];
  return lines.filter(Boolean).join(' ');
}

type Pending = { id: string; name: string; isGroup: boolean; links: number; blueprints: BlueprintsRemoval | null };

/** Delete a world trait or group. Its links go with it, so a linked one asks first, naming the count. A
 *  non-empty Blueprints group asks too, saying which links it detaches and which traits reach the player. */
export function useRemoveWorldTrait(): { ask: (id: string, isGroup: boolean) => void; dialog: ReactNode } {
  const { t } = useTranslation('editor');
  const { traits, traitGroups, entities, removeTrait, removeTraitGroup, placeholders } = useTraitStore();
  const [pending, setPending] = useState<Pending | null>(null);
  const remove = (id: string, isGroup: boolean) => (isGroup ? removeTraitGroup(id) : removeTrait(id));
  const ask = (id: string, isGroup: boolean) => {
    const group = isGroup ? traitGroups.find((g) => g.id === id) : undefined;
    const blueprints = group?.system === 'blueprints' && groupHoldsItems({ traits, traitGroups }, id)
      ? removeBlueprints({ traits, traitGroups }, entities)
      : null;
    const links = blueprints ? 0 : linksTo(entities, id);
    const name = (group ?? traits.find((t) => t.id === id))?.name ?? '';
    if (links || blueprints) setPending({ id, name, isGroup, links, blueprints });
    else remove(id, isGroup);
  };
  const title = pending?.blueprints
    ? t(($) => $.editor.useRemoveWorldTrait.removeNamed, { name: labelPlaceholders(pending.name, placeholders) })
    : t(($) => $.editor.useRemoveWorldTrait.deleteNamed, { name: labelPlaceholders(pending?.name ?? '', placeholders) });
  const description = pending?.blueprints
    ? blueprintsLine(pending.blueprints)
    : usedByText({ kind: 'links', links: pending?.links ?? 0 }) ?? '';
  const dialog = (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={(open) => { if (!open) setPending(null); }}
      title={title}
      description={description}
      onConfirm={() => {
        if (pending) remove(pending.id, pending.isGroup);
        setPending(null);
      }}
    />
  );
  return { ask, dialog };
}
