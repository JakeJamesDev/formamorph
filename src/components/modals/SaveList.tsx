import { type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EditorDndContext, StableSortableContext } from '@/components/dnd/EditorDndContext';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import { ActionIcon } from '@/lib/actionIcons';
import { formatSaveTimestamp } from '@/lib/saveOrdering';
import { cn } from '@/lib/utils';
import { NeedsVersion } from '@/components/NeedsVersion';

export interface SaveListItem {
  id: string;
  name: string;
  timestamp: number;
  gameTime: number;
  isAutosave?: boolean;
  /** The save format this app cannot read, when the save needs a newer Formamorph. The row then cannot be picked. */
  lockedFormat?: number;
}

const gameTimeParts = (time: number) => {
  const hours = Math.floor(time);
  return { hours, minutes: Math.floor((time - hours) * 60) };
};

function SortableSaveRow<T extends SaveListItem>({ row, disabled, busy, pickLabel, exportBlock, onPick, onExport, onDelete }: {
  row: T;
  /** Why the save may not be exported; the button then shows disabled with it as its tooltip. */
  exportBlock: string | null;
  disabled: boolean;
  busy: boolean;
  pickLabel: string;
  onPick: (row: T) => void;
  onExport: (row: T) => void;
  onDelete: (row: T) => void;
}) {
  const { t } = useTranslation('game');
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: row.id, disabled });
  const style = {
    // Translation preserves each row's own height when long save names wrap.
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 1 : undefined,
  };
  const details = (
    <>
      <div className="break-words font-medium">
        {row.name}
        {row.isAutosave && (
          <span className="relative -top-[2px] ml-2 inline-block rounded bg-info/15 px-1.5 py-px align-middle text-[10px] font-semibold uppercase leading-none tracking-wide text-info">
            {t(($) => $.game.loadGame.autosave)}
          </span>
        )}
      </div>
      <div className="text-meta opacity-70">
        {t(($) => $.game.loadGame.saveTimes, {
          date: formatSaveTimestamp(row.timestamp),
          gameTime: t(($) => $.game.loadGame.gameTime, gameTimeParts(row.gameTime)),
        })}
      </div>
    </>
  );

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'flex w-full items-center gap-1 rounded-md border border-input bg-background pr-1 text-left text-label transition-colors',
        disabled ? 'pointer-events-none opacity-50' : 'hover:bg-accent hover:text-accent-foreground',
      )}
    >
      <Tip tip={t(($) => $.game.loadGame.dragToReorder)}>
        <span
          {...attributes}
          {...listeners}
          className="flex shrink-0 self-stretch cursor-grab touch-none items-center rounded-sm px-1 py-2 text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <GripVertical className="h-4 w-4" />
        </span>
      </Tip>
      {row.lockedFormat !== undefined ? (
        <div className="flex min-w-0 flex-1 items-center gap-2 py-2">
          <div className="min-w-0 flex-1">{details}</div>
          <NeedsVersion kind="save" format={row.lockedFormat} inline />
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-disabled={disabled}
          aria-label={pickLabel}
          className="min-w-0 flex-1 cursor-pointer rounded-sm py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          onClick={() => { if (!disabled) onPick(row); }}
          onKeyDown={(event) => {
            if (!disabled && (event.key === 'Enter' || event.key === ' ')) {
              event.preventDefault();
              onPick(row);
            }
          }}
        >
          {details}
        </div>
      )}
      <Tip tip={exportBlock ?? t(($) => $.game.loadGame.exportSave)}>
        <Button
          variant="ghost"
          size="sm"
          className={cn('h-7 w-7 shrink-0 p-0', exportBlock && 'cursor-not-allowed opacity-50')}
          aria-label={t(($) => $.game.loadGame.exportSaveNamed, { name: row.name })}
          aria-disabled={exportBlock ? true : undefined}
          aria-description={exportBlock ?? undefined}
          disabled={disabled || busy}
          onClick={(event) => { event.stopPropagation(); if (!exportBlock) onExport(row); }}
        >
          <ActionIcon.export className="h-3.5 w-3.5" />
        </Button>
      </Tip>
      <Tip tip={t(($) => $.game.loadGame.deleteSave)}>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 shrink-0 p-0 text-destructive"
          aria-label={t(($) => $.game.loadGame.deleteSaveNamed, { name: row.name })}
          disabled={disabled}
          onClick={(event) => { event.stopPropagation(); onDelete(row); }}
        >
          <X className="h-4 w-4" />
        </Button>
      </Tip>
    </div>
  );
}

export function SaveList<T extends SaveListItem>({ rows, disabled = false, busy = false, getPickLabel, getExportBlock, onPick, onExport, onDelete, onReorder }: {
  rows: T[];
  disabled?: boolean;
  busy?: boolean;
  getPickLabel?: (row: T) => string;
  /** Why a save may not be exported, or null. */
  getExportBlock?: (row: T) => string | null;
  onPick: (row: T) => void;
  onExport: (row: T) => void;
  onDelete: (row: T) => void;
  onReorder: (rows: T[]) => void;
}) {
  const { t } = useTranslation('game');
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = rows.findIndex((row) => row.id === active.id);
    const to = rows.findIndex((row) => row.id === over.id);
    if (from < 0 || to < 0) return;
    onReorder(arrayMove(rows, from, to));
  };

  return (
    <EditorDndContext onDragEnd={handleDragEnd}>
      <StableSortableContext items={rows} strategy={verticalListSortingStrategy}>
        {rows.map((row) => (
          <SortableSaveRow
            key={row.id}
            row={row}
            disabled={disabled}
            busy={busy}
            pickLabel={getPickLabel?.(row) ?? t(($) => $.game.loadGame.loadSave, { name: row.name })}
            exportBlock={getExportBlock?.(row) ?? null}
            onPick={onPick}
            onExport={onExport}
            onDelete={onDelete}
          />
        ))}
      </StableSortableContext>
    </EditorDndContext>
  );
}
