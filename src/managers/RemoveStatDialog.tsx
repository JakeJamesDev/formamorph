import { useImperativeHandle, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { labelPlaceholders } from '@/lib/placementLetters';

export type PendingStatRemoval = { id: string; name: string; isGroup: boolean; description: string };

/** The confirmation, open while a stat or stat group is pending. */
export function RemoveStatDialog({ handle, onRemoved }: {
  handle: Ref<(pending: PendingStatRemoval) => void>;
  onRemoved: (id: string) => void;
}) {
  const { t } = useTranslation('editor');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { removeStat, removeStatGroup } = useWorldActions();
  // Held here, so opening it redraws no list.
  const [pending, setPending] = useState<PendingStatRemoval | null>(null);
  useImperativeHandle(handle, () => setPending, []);
  const name = labelPlaceholders(pending?.name ?? '', placeholders);
  return (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={(open) => { if (!open) setPending(null); }}
      title={pending?.isGroup
        ? t(($) => $.editor.useWorldStatsAdapter.removeNamed, { name })
        : t(($) => $.editor.useWorldStatsAdapter.deleteNamed, { name })}
      description={pending?.description ?? ''}
      onConfirm={() => {
        if (pending) {
          if (pending.isGroup) removeStatGroup(pending.id);
          else removeStat(pending.id);
          onRemoved(pending.id);
        }
        setPending(null);
      }}
    />
  );
}
