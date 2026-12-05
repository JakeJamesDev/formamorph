import { useTranslation } from 'react-i18next';
import AddFromLibraryModal, { type LibraryPick } from './AddFromLibraryModal';
import type { LibraryKind } from '@/lib/librarySources';

/**
 * Point a copy whose source is gone at a library item instead.
 *
 * This is the way back from a source the author republished: a republished source is a new listing with a
 * new identity, so nothing reconnects on its own. The copy takes the picked item's content and follows it.
 */
const ReplaceSourceModal = ({ open, onOpenChange, kind, name, onReplace }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: LibraryKind;
  /** The copy being repaired, named in the title so the picker says what it is for. */
  name: string;
  onReplace: (pick: LibraryPick) => void;
}) => {
  const { t } = useTranslation('game');
  return (
    <AddFromLibraryModal
      surface="replaceSource"
      open={open}
      onOpenChange={onOpenChange}
      kind={kind}
      title={t(($) => $.game.replaceSource.title, { name })}
      description={kind === 'entity'
        ? t(($) => $.game.replaceSource.entityDescription)
        : t(($) => $.game.replaceSource.dictionaryDescription)}
      emptyMessage={kind === 'entity'
        ? t(($) => $.game.replaceSource.entityEmpty)
        : t(($) => $.game.replaceSource.dictionaryEmpty)}
      confirmLabel={t(($) => $.game.replaceSource.replace)}
      single
      alwaysLink
      onConfirm={(picks) => { if (picks[0]) onReplace(picks[0]); }}
    />
  );
};

export default ReplaceSourceModal;
