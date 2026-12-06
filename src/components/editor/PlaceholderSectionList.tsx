import { Fragment, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown } from 'lucide-react';
import ChipRowHeading from '@/components/prompt/ChipRowHeading';
import { OwnerIcon } from '@/components/prompt/OwnerHeading';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { chipRowPath, chipSectionOpens, type ChipRow } from '@/lib/chipVocabulary';
import { decodePlaceholderToken } from '@/lib/placeholders';
import { cn } from '@/lib/utils';
import type { Placeholder } from '@/types';
import { Hint } from '@/components/ui/typography';

/** The placeholder a row names, or `''` for a row whose token names none — which no placeholder vocabulary
 *  produces, and which is the same `''` as picking nothing, so such a row is never marked as the pick. */
const rowId = (row: ChipRow): string => decodePlaceholderToken(row.token)?.id ?? '';

/** True where `id` is the pick. Picking nothing is `''`, which no row may match. */
const isPicked = (id: string, selectedId: string): boolean => id !== '' && id === selectedId;

/** The row index per rows list, built on the first lookup. Callers pass memoized lists, so none changes in place. */
const rowsById = new WeakMap<readonly ChipRow[], Map<string, ChipRow>>();

/** The first row naming `selectedId`. Many pickers over one rows list share one index of it. */
function pickedRow(rows: readonly ChipRow[], selectedId: string): ChipRow | undefined {
  if (selectedId === '') return undefined;
  let byId = rowsById.get(rows);
  if (!byId) {
    byId = new Map();
    for (const row of rows) {
      const id = rowId(row);
      if (id !== '' && !byId.has(id)) byId.set(id, row);
    }
    rowsById.set(rows, byId);
  }
  return byId.get(selectedId);
}

/**
 * What a closed picker shows for the row it settled on: an owner's placeholder as the whole `Keeper › Mood`
 * behind that owner's icon, and a shared one as its plain name. The path is what keeps a pick clear once the
 * list is gone — under the open list the owner's heading said whose it was, and the heading closes with it.
 */
export const PlaceholderRowPath = ({ row }: { row: ChipRow }) => (
  row.headingKind === 'owner' && row.ownerKind ? (
    <span className="flex min-w-0 items-center gap-1">
      <OwnerIcon kind={row.ownerKind} />
      <span className="truncate">{chipRowPath(row)}</span>
    </span>
  ) : <span className="truncate">{row.label}</span>
);

/** The open list. Its own component, so a closed picker builds no row elements: Radix mounts the content only
 *  while open, and a component element renders only once mounted. */
function SectionRows({ rows, selectedId, placeholders, onPick }: {
  rows: readonly ChipRow[];
  selectedId: string;
  placeholders?: readonly Placeholder[];
  onPick: (id: string) => void;
}) {
  const { t } = useTranslation('editor');
  return (
    <ScrollArea className="max-h-56">
      {/* A heading is drawn off the first row under it, so a section nothing offers shows none. */}
      {rows.map((row, i) => (
        <Fragment key={row.token}>
          {chipSectionOpens(rows, i) && row.heading && (
            <div className="px-2 pb-0.5 pt-1.5"><ChipRowHeading row={row} placeholders={placeholders} /></div>
          )}
          <button
            type="button"
            data-testid="placeholder-section-row"
            onClick={() => onPick(rowId(row))}
            className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-label hover:bg-accent"
          >
            <span className="min-w-0 flex-1 truncate">{row.label}</span>
            {isPicked(rowId(row), selectedId) && <Check className="h-4 w-4 shrink-0" aria-hidden />}
          </button>
        </Fragment>
      ))}
      {!rows.length && <Hint className="px-2 py-1.5">{t(($) => $.editor.placeholderSectionList.noPlaceholders)}</Hint>}
    </ScrollArea>
  );
}

/**
 * The picker every placeholder-choosing dropdown is: a popover over the vocabulary's own sectioned rows,
 * folders headed as quiet text and owners as their heading with an icon, so the Pins dropdown and the find
 * bar read the same list the palette bar and the `{` menu do. Rows under an owner read bare — the heading
 * already says whose they are.
 *
 * Not a Radix Select: a Select renders its listbox in a portal of its own, which the editor dialog's scroll
 * lock puts out of the wheel's reach, and it takes plain strings where a heading needs an owner's name with
 * its chips drawn. `portal={false}` keeps the list inside the dialog's own subtree, where the wheel reaches
 * it.
 */
export function PlaceholderSectionList({
  rows, selectedId, onSelect, placeholders, empty, footer, trigger, className,
}: {
  rows: readonly ChipRow[];
  /** The placeholder the picker has selected, or `''` while none is selected. */
  selectedId: string;
  onSelect: (id: string) => void;
  /** Everything a chip in an owner's name could point at. Defaults to the bound store's list. */
  placeholders?: readonly Placeholder[];
  /** What the trigger reads while nothing is picked. */
  empty?: string;
  /** Drawn under the rows, inside the popover — the find bar's Create row. Given the close, so a footer that
   *  settles the pick can shut the list behind it. */
  footer?: (close: () => void) => ReactNode;
  /** The trigger this picker hangs off, wrapped around what the pick reads as. Absent, a full-width button. */
  trigger?: (content: ReactNode) => ReactNode;
  className?: string;
}) {
  const { t } = useTranslation('editor');
  const [open, setOpen] = useState(false);
  const selected = pickedRow(rows, selectedId);
  const content = selected ? <PlaceholderRowPath row={selected} />
    : <span className="truncate text-muted-foreground">{empty ?? t(($) => $.editor.placeholderSectionList.selectPlaceholder)}</span>;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild pressOpen>
        {trigger ? trigger(content) : (
          // A plain button, not `role="combobox"`: a combobox takes its accessible name from a label rather
          // than from its contents, and what this trigger is named is exactly what it reads.
          <Button
            type="button"
            variant="outline"
            className={cn('w-full justify-between gap-1 font-normal', className)}
          >
            {content}
            <ChevronDown className="h-4 w-4 shrink-0 opacity-50" aria-hidden />
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent portal={false} align="start" className="w-64 p-1">
        <SectionRows
          rows={rows}
          selectedId={selectedId}
          placeholders={placeholders}
          onPick={(id) => { onSelect(id); setOpen(false); }}
        />
        {footer?.(() => setOpen(false))}
      </PopoverContent>
    </Popover>
  );
}

export default PlaceholderSectionList;
