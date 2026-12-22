import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import type { LibraryKind } from '@/lib/librarySources';

/** A file waiting for the player to agree that it replaces the library item's changes. */
export interface ReplaceAsk {
  kind: LibraryKind;
  name: string;
  /** The library item has no changes of its own, so none are named as lost. */
  unchanged?: boolean;
  /** The open world holds a copy that changes with the item. */
  linkedCopy?: boolean;
  confirm: () => void;
}

/** The question before an imported file replaces a library item. Cancel writes nothing. */
export function ReplaceLibraryItemDialog({ ask, onClose }: { ask: ReplaceAsk | null; onClose: () => void }) {
  const { t } = useTranslation('game');
  const name = ask?.name ?? '';
  const body = ask?.unchanged
    ? t(($) => $.game.replaceLibraryItem.unchangedBody, { name })
    : t(($) => $.game.replaceLibraryItem.body, { name });
  return (
    <ConfirmDialog
      open={!!ask}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={ask?.kind === 'dictionary'
        ? t(($) => $.game.replaceLibraryItem.dictionaryTitle)
        : t(($) => $.game.replaceLibraryItem.entityTitle)}
      description={ask?.linkedCopy ? `${body} ${t(($) => $.game.replaceLibraryItem.linkedCopyLine)}` : body}
      confirmLabel={t(($) => $.game.replaceLibraryItem.confirm)}
      onConfirm={ask?.confirm}
    />
  );
}
