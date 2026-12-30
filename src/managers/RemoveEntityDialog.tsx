import { useImperativeHandle, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { labelPlaceholders } from '@/lib/placementLetters';

export type PendingRemoval = { id: string; name: string; line: string };

/** The confirmation, open while an entity is pending. It shows what `ask` read when it opened. */
export function RemoveEntityDialog({ handle }: { handle: Ref<(pending: PendingRemoval) => void> }) {
  const { t } = useTranslation('editor');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { removeEntity } = useWorldActions();
  // Held here, so opening it redraws no list.
  const [pending, setPending] = useState<PendingRemoval | null>(null);
  useImperativeHandle(handle, () => setPending, []);
  const onClose = () => setPending(null);
  return (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={t(($) => $.editor.useRemoveEntity.deleteTitle, { name: labelPlaceholders(pending?.name ?? '', placeholders) })}
      description={pending?.line}
      onConfirm={() => {
        if (pending) removeEntity(pending.id);
        onClose();
      }}
    />
  );
}
