import { useEffect, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { LinkExplanation } from '@/components/modals/LinkExplanation';
import type { LibraryKind } from '@/lib/librarySources';

const linkChoices: ComponentProps<typeof LinkExplanation>['choices'] = ['own', 'other', 'independent'];

/**
 * Review a file about to become world content: what it is called, and whether it arrives through the
 * library or on its own.
 *
 * With the link kept, the world holds a copy linked to the file's library item. Without it, the world holds the only copy.
 */
const ImportContentModal = ({ kind, name, othersListing, onCancel, onConfirm }: {
  /** Which library the file belongs to, or null while nothing is under review. */
  kind: LibraryKind | null;
  /** The content's own name, as the file gives it. */
  name: string;
  /** The file names a listing that is not the player's own. */
  othersListing?: boolean;
  onCancel: () => void;
  onConfirm: (link: boolean) => void;
}) => {
  const { t } = useTranslation(['game', 'shared']);
  const [link, setLink] = useState(true);

  // Each file is reviewed on its own terms, so the choice starts checked again for the next one.
  useEffect(() => { if (kind) setLink(true); }, [kind]);

  if (!kind) return null;
  return (
    <Dialog open onOpenChange={(next) => { if (!next) onCancel(); }}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>
            {kind === 'entity' ? t(($) => $.game.importContent.entityTitle) : t(($) => $.game.importContent.dictionaryTitle)}
          </DialogTitle>
          <DialogDescription>{name}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <Checkbox checked={link} onCheckedChange={(v) => setLink(v === true)} className="shrink-0" />
            <span>{t(($) => $.game.importContent.linkThroughLibrary)}</span>
          </label>
          <LinkExplanation value={!link ? 'independent' : othersListing ? 'other' : 'own'} choices={linkChoices} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>{t(($) => $.shared.buttons.cancel)}</Button>
          <Button onClick={() => onConfirm(link)}>
            {kind === 'entity' ? t(($) => $.game.importContent.entityConfirm) : t(($) => $.game.importContent.dictionaryConfirm)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ImportContentModal;
