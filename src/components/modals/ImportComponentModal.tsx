import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Hint, Meta } from '@/components/ui/typography';
import { installedRows, onlineRows, type AssociationRow } from '@/lib/componentImport';
import type { LibraryKind } from '@/lib/librarySources';

export interface ImportComponentModalProps {
  /** Which library the file belongs to, or null while nothing is under review. */
  kind: LibraryKind | null;
  /** The content's own name, as the file gives it. */
  name: string;
  /** The worlds the file names, each matched against this machine. */
  rows: AssociationRow[];
  /** The installed worlds the player ticked, by listing id. */
  selected: readonly string[];
  /** The file names worlds this machine has not got, and the player is offline. */
  offline: boolean;
  onToggle: (listingId: string, on: boolean) => void;
  /** Open Community Creations on one of the worlds the file names. */
  onFind: (listingId: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Review a component file about to join the library: what it is called, and which of the worlds it suits
 * it joins.
 *
 * Every world here is the file's own claim of compatibility. None of it links anything on its own: a
 * world is linked because the player ticked it, and a world this machine has not got is downloaded
 * through Community Creations like any other. Importing with nothing ticked adds the component alone.
 */
export function ImportComponentModal({
  kind, name, rows, selected, offline, onToggle, onFind, onCancel, onConfirm,
}: ImportComponentModalProps) {
  const { t } = useTranslation(['game', 'shared']);
  if (!kind) return null;
  const installed = installedRows(rows);
  const online = onlineRows(rows);
  const picked = new Set(selected);

  return (
    <Dialog open onOpenChange={(next) => { if (!next) onCancel(); }}>
      <DialogContent surface="importComponent" className="flex max-h-[85dvh] flex-col sm:max-w-[480px]">
        <DialogHeader className="shrink-0">
          <DialogTitle>
            {kind === 'entity' ? t(($) => $.game.importComponent.entityTitle) : t(($) => $.game.importComponent.dictionaryTitle)}
          </DialogTitle>
          <DialogDescription>{name}</DialogDescription>
        </DialogHeader>

        <ScrollArea className="-mx-1 min-h-0 flex-1 px-1">
          <div className="space-y-4 pr-1">
            {!rows.length && (
              <Meta as="p">{t(($) => $.game.importComponent.noWorlds)}</Meta>
            )}

            {installed.length > 0 && (
              <div className="space-y-2">
                <p className="text-label font-medium">{t(($) => $.game.importComponent.addToYourWorlds)}</p>
                <Hint>{t(($) => $.game.importComponent.addsLinkedCopy)}</Hint>
                {installed.map((row) => (
                  <label key={row.listingId} className="flex cursor-pointer items-center gap-2">
                    <Checkbox
                      checked={picked.has(row.listingId)}
                      onCheckedChange={(on) => onToggle(row.listingId, on === true)}
                      className="shrink-0"
                    />
                    <span className="truncate">{row.worldName ?? row.name}</span>
                  </label>
                ))}
              </div>
            )}

            {online.length > 0 && (
              <div className="space-y-2">
                <p className="text-label font-medium">{t(($) => $.game.importComponent.worldsYouDoNotHave)}</p>
                <Hint>
                  {offline
                    ? t(($) => $.game.importComponent.offline)
                    : t(($) => $.game.importComponent.downloadHint)}
                </Hint>
                {online.map((row) => (
                  <div key={row.listingId} className="flex items-center justify-between gap-2">
                    <span className="truncate">{row.name}</span>
                    <Button variant="outline" size="sm" disabled={offline} onClick={() => onFind(row.listingId)}>
                      {t(($) => $.game.importComponent.openListing)}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </ScrollArea>

        <DialogFooter className="shrink-0">
          <Button variant="outline" onClick={onCancel}>{t(($) => $.shared.buttons.cancel)}</Button>
          <Button onClick={onConfirm}>
            {kind === 'entity' ? t(($) => $.game.importComponent.entityConfirm) : t(($) => $.game.importComponent.dictionaryConfirm)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
