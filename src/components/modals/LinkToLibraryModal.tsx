import { useTranslation } from 'react-i18next';
import AddFromLibraryModal, { type LibraryPick } from './AddFromLibraryModal';
import type { LibraryKind } from '@/lib/librarySources';

/**
 * Reconnect an independent copy to a library item it already matches, or to one it has drifted from.
 *
 * The picker chooses a source; it never brings content across. A copy whose content still matches becomes
 * Linked, and one that differs becomes a Local replacement, so the author keeps what this world holds.
 */
const LinkToLibraryModal = ({ open, onOpenChange, kind, onLink }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: LibraryKind;
  onLink: (pick: LibraryPick) => void;
}) => {
  const { t } = useTranslation('game');
  return (
    <AddFromLibraryModal
      open={open}
      onOpenChange={onOpenChange}
      kind={kind}
      title={t(($) => $.game.linkToLibrary.title)}
      description={kind === 'entity'
        ? t(($) => $.game.linkToLibrary.entityDescription)
        : t(($) => $.game.linkToLibrary.dictionaryDescription)}
      emptyMessage={kind === 'entity'
        ? t(($) => $.game.linkToLibrary.entityEmpty)
        : t(($) => $.game.linkToLibrary.dictionaryEmpty)}
      confirmLabel={t(($) => $.game.linkToLibrary.link)}
      single
      alwaysLink
      onConfirm={(picks) => { if (picks[0]) onLink(picks[0]); }}
    />
  );
};

export default LinkToLibraryModal;
