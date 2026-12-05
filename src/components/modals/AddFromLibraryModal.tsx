import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/search-field';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Hint, Meta } from '@/components/ui/typography';
import { LinkExplanation } from '@/components/modals/LinkExplanation';
import { BlockedActionTip } from '@/components/BlockedActionTip';
import { cn } from '@/lib/utils';
import { useLibraryAddBlock } from '@/lib/useSupporterCopyBlock';
import { libraryItemData, libraryItems, type LibraryItemSummary, type LibraryKind } from '@/lib/librarySources';
import type { LinkableContent } from '@/lib/linkedContent';
import type { SurfaceIdName } from '@/components/ui/surface';

type LinkChoice = ComponentProps<typeof LinkExplanation>['value'];

const linkChoices: readonly LinkChoice[] = ['own', 'other', 'independent'];

/** One picked library item with the content behind it. */
export interface LibraryPick {
  source: LibraryItemSummary;
  data: LinkableContent;
}

interface AddFromLibraryModalProps {
  /** The surface id this picker reports, for a use of it that has one. */
  surface?: SurfaceIdName;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: LibraryKind;
  title: string;
  description: string;
  /** Shown when the library has no items to pick from. */
  emptyMessage: string;
  /** The affirmative action's label. */
  confirmLabel: string;
  /** Pick exactly one instead of several. */
  single?: boolean;
  /** Hide the link choice and always link, which is what reconnecting an independent copy does. */
  alwaysLink?: boolean;
  /** This opening continues the last one, so the picks and the link choice stay as the author left them.
   *  Set by Back out of the connection step, which is the one way back into an unfinished pick. */
  resume?: boolean;
  /** Row content after the checkbox and before the name — a portrait or a count. */
  renderRow?: (item: LibraryItemSummary) => ReactNode;
  onConfirm: (picks: LibraryPick[], link: boolean) => void;
}

/**
 * Pick library items to bring into the world being edited.
 *
 * Every row names its author and where it came from, because two library items may share a name and the
 * name alone cannot tell them apart. The link choice decides whether the copies follow what they came from
 * or arrive independent; it is on by default, and picking an existing item never makes a second one.
 */
function AddFromLibraryModal({
  open, onOpenChange, kind, title, description, emptyMessage, confirmLabel,
  single, alwaysLink, resume, renderRow, onConfirm, surface,
}: AddFromLibraryModalProps) {
  const { t } = useTranslation(['game', 'shared']);
  const [list, setList] = useState<LibraryItemSummary[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [link, setLink] = useState(true);
  const [loading, setLoading] = useState(true);
  const addBlock = useLibraryAddBlock();

  // Read through a ref: `resume` describes the opening this effect is reacting to, so a change to it alone
  // must not re-run the load.
  const resuming = useRef(resume);
  resuming.current = resume;

  useEffect(() => {
    if (!open) return;
    // A resumed opening is the same pick still being made, so only a fresh one starts over.
    if (!resuming.current) {
      setSelectedIds([]);
      setSearch('');
      setLink(true);
    }
    setLoading(true);
    libraryItems(kind)
      .then(setList)
      .catch(() => setList([]))
      .finally(() => setLoading(false));
  }, [open, kind]);

  // Filter without sorting, so the library keeps the order the author knows it in.
  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return list;
    return list.filter((item) => `${item.name} ${item.authorLine} ${item.sourceLine}`.toLowerCase().includes(term));
  }, [list, search]);

  const toggle = (id: string) =>
    setSelectedIds((prev) => {
      if (single) return prev.includes(id) ? [] : [id];
      return prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id];
    });

  const picked = useMemo(() => list.filter((item) => selectedIds.includes(item.id)), [list, selectedIds]);
  const linking = !!alwaysLink || link;
  const explanation: LinkChoice = !linking
    ? 'independent'
    : picked.some((item) => !item.owned) ? 'other' : 'own';

  const handleConfirm = async () => {
    if (!selectedIds.length) return;
    // Preserve list order; skip any item that vanished between listing and confirming.
    const ordered = list.filter((item) => selectedIds.includes(item.id));
    const loaded = await Promise.all(ordered.map(async (source) => {
      const data = await libraryItemData(kind, source.id);
      return data ? { source, data } : null;
    }));
    onConfirm(loaded.filter((pick): pick is LibraryPick => pick !== null), linking);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent surface={surface} className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {loading ? (
          <Meta as="p" className="py-6 text-center">{t(($) => $.game.addFromLibrary.loading)}</Meta>
        ) : list.length === 0 ? (
          <Hint className="py-6 text-center">{emptyMessage}</Hint>
        ) : (
          <>
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder={t(($) => $.game.addFromLibrary.searchLibrary)}
              aria-label={t(($) => $.game.addFromLibrary.searchLibrary)}
            />
            <ScrollArea className="max-h-[50dvh] pr-2">
              <div className="space-y-1">
                {shown.map((item) => {
                  const blocked = addBlock(item);
                  return (
                    <BlockedActionTip key={item.id} reason={blocked}>
                      <div
                        onClick={() => { if (!blocked) toggle(item.id); }}
                        aria-disabled={blocked ? true : undefined}
                        className={cn('flex items-center gap-2 rounded-md p-2', blocked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-secondary')}
                      >
                        <Checkbox
                          checked={selectedIds.includes(item.id)}
                          disabled={!!blocked}
                          onCheckedChange={() => toggle(item.id)}
                          onClick={(e) => e.stopPropagation()}
                          className="shrink-0"
                        />
                        {renderRow?.(item)}
                        <div className="min-w-0 flex-grow">
                          <p className="truncate">{item.name}</p>
                          <Meta as="p" className="truncate">{t(($) => $.game.addFromLibrary.authorAndSource, { author: item.authorLine, source: item.sourceLine })}</Meta>
                        </div>
                      </div>
                    </BlockedActionTip>
                  );
                })}
                {shown.length === 0 && (
                  <Meta as="p" className="py-6 text-center">{t(($) => $.game.addFromLibrary.noMatch)}</Meta>
                )}
              </div>
            </ScrollArea>
            <div className="space-y-1">
              {!alwaysLink && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <Checkbox checked={link} onCheckedChange={(v) => setLink(v === true)} className="shrink-0" />
                  <span>{t(($) => $.game.addFromLibrary.linkToLibrary)}</span>
                </label>
              )}
              <LinkExplanation value={explanation} choices={linkChoices} />
            </div>
          </>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t(($) => $.shared.buttons.cancel)}</Button>
          <Button onClick={handleConfirm} disabled={selectedIds.length === 0}>{confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default AddFromLibraryModal;
