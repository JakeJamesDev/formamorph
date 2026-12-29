import { useImperativeHandle, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useTraitStore } from '@/contexts/TraitStoreContext';
import { labelPlaceholders } from '@/lib/placementLetters';
import type { BlueprintsRemoval } from '@/lib/traitLinks';
import { usedByText } from '@/lib/usedByText';

export type PendingTraitRemoval = { id: string; name: string; isGroup: boolean; links: number; blueprints: BlueprintsRemoval | null };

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

/** The confirmation, open while a world trait or group is pending. */
export function RemoveWorldTraitDialog({ handle }: { handle: Ref<(pending: PendingTraitRemoval) => void> }) {
  const { t } = useTranslation('editor');
  const { removeTrait, removeTraitGroup, placeholders } = useTraitStore();
  // Held here, so opening it redraws no list.
  const [pending, setPending] = useState<PendingTraitRemoval | null>(null);
  useImperativeHandle(handle, () => setPending, []);
  const title = pending?.blueprints
    ? t(($) => $.editor.useRemoveWorldTrait.removeNamed, { name: labelPlaceholders(pending.name, placeholders) })
    : t(($) => $.editor.useRemoveWorldTrait.deleteNamed, { name: labelPlaceholders(pending?.name ?? '', placeholders) });
  const description = pending?.blueprints
    ? blueprintsLine(pending.blueprints)
    : usedByText({ kind: 'links', links: pending?.links ?? 0 }) ?? '';
  return (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={(open) => { if (!open) setPending(null); }}
      title={title}
      description={description}
      onConfirm={() => {
        if (pending) {
          if (pending.isGroup) removeTraitGroup(pending.id);
          else removeTrait(pending.id);
        }
        setPending(null);
      }}
    />
  );
}
