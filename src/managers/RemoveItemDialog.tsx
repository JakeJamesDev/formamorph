import { useImperativeHandle, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useDerivedWorld } from '@/contexts/authoredWorldStore';
import { labelPlaceholders } from '@/lib/placementLetters';

export type PendingItemRemoval = { id: string; name: string; text: string };

/** The confirmation, open while an item is pending. */
export function RemoveItemDialog({ handle, onRemove }: {
  handle: Ref<(pending: PendingItemRemoval) => void>;
  onRemove: (id: string) => void;
}) {
  const { t } = useTranslation(['editor', 'shared']);
  const placeholders = useDerivedWorld('allPlaceholders');
  // Held here, so opening it redraws no list.
  const [pending, setPending] = useState<PendingItemRemoval | null>(null);
  useImperativeHandle(handle, () => setPending, []);
  const name = labelPlaceholders(pending?.name ?? '', placeholders);
  return (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={(open) => { if (!open) setPending(null); }}
      title={name
        ? t(($) => $.editor.useWorldItemsAdapter.deleteTitle, { name })
        : t(($) => $.editor.useWorldItemsAdapter.deleteTitleUnnamed)}
      description={pending?.text ?? ''}
      confirmLabel={t(($) => $.shared.buttons.delete)}
      destructive
      onConfirm={() => {
        if (pending) onRemove(pending.id);
        setPending(null);
      }}
    />
  );
}
