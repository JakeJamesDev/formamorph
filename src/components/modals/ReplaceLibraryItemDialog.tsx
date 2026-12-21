import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import type { LibraryKind } from '@/lib/librarySources';

/** A file waiting for the player to agree that it replaces the library item's changes. */
export interface ReplaceAsk {
  kind: LibraryKind;
  name: string;
  confirm: () => void;
}

/** The question before an imported file replaces a library item that has changes. Cancel writes nothing. */
export function ReplaceLibraryItemDialog({ ask, onClose }: { ask: ReplaceAsk | null; onClose: () => void }) {
  const { t } = useTranslation('game');
  return (
    <ConfirmDialog
      open={!!ask}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={ask?.kind === 'dictionary'
        ? t(($) => $.game.replaceLibraryItem.dictionaryTitle)
        : t(($) => $.game.replaceLibraryItem.entityTitle)}
      description={t(($) => $.game.replaceLibraryItem.body, { name: ask?.name ?? '' })}
      confirmLabel={t(($) => $.game.replaceLibraryItem.confirm)}
      onConfirm={ask?.confirm}
    />
  );
}
