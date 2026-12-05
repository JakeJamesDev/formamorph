import type { ReactNode } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { GroupIcon } from '@/lib/elementIcons';
import { cn } from '@/lib/utils';
import { Tip } from '@/components/ui/tooltip';
import { OverlayTitle, TITLE_SCRIM, WorldCardShell } from '@/components/WorldCardShell';
import type { LibraryGroup } from '@/lib/libraryOrganization';
import { cardLayoutFor, type ThumbAspect } from '@/lib/thumbAspect';
import { ThumbPicture } from '@/components/PictureImg';
import type { Picture } from '@/lib/layeredImages';

/** How many member thumbnails the detailed layout's folder card shows. */
const MOSAIC_CELLS = 4;

/** The 2x2 mini-mosaic that makes a folder card recognizable at a glance. */
function GroupMosaic({ thumbnails, placeholders, aspect, className }: {
  thumbnails: (Picture | undefined)[];
  placeholders?: ReactNode[];
  aspect: ThumbAspect;
  className?: string;
}) {
  const cells = Array.from({ length: MOSAIC_CELLS }, (_, i) => thumbnails[i]);

  return (
    <div data-folder-mosaic className={cn('grid grid-cols-2 grid-rows-2 gap-px bg-border', className)}>
      {cells.map((thumbnail, index) => (
        <div key={index} className="relative overflow-hidden bg-muted">
          {thumbnail ? (
            <ThumbPicture src={thumbnail} aspect={aspect} alt="" className="h-full w-full select-none pointer-events-none" />
          ) : placeholders?.[index]}
        </div>
      ))}
    </div>
  );
}

/**
 * A folder's tile in a library grid: a picture of what is inside, its name, and how many it holds.
 *
 * Draggable and sortable like any other tile, so a folder can be reordered and resized; clicking it
 * opens the folder view rather than a popup.
 *
 * @param thumbnails - Member thumbnails in member order; the detailed card shows the first four
 * @param placeholders - The art for members with no thumbnail, in the same order
 * @param face - The top-left region of the folder's own board, which the grid layout draws on the tile
 * @param presetName - The prompt preset this folder applies, when it carries one
 */
export function LibraryGroupTile({
  group, thumbnails, placeholders, face, aspect, layout, fill, compact, presetName, onOpen,
}: {
  group: LibraryGroup;
  thumbnails: (Picture | undefined)[];
  placeholders?: ReactNode[];
  face?: ReactNode;
  /** The shape of the member art, which is what the mosaic's crops anchor by. */
  aspect: ThumbAspect;
  layout: 'grid' | 'detailed';
  fill?: boolean;
  compact?: boolean;
  presetName?: string;
  onOpen: (groupId: string) => void;
}) {
  const { t } = useTranslation('game');
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    // The tile board slides displaced tiles itself; dnd-kit's layout animation would stack a second
    // offset on the same move, so the tile starts twice as far away.
    useSortable({ id: group.id, animateLayoutChanges: layout === 'grid' ? () => false : undefined });
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 1 : undefined,
  };
  const count = t(($) => $.game.library.itemCount, { count: group.members.length });

  if (layout === 'detailed') {
    return (
      <WorldCardShell
        ref={setNodeRef}
        style={style}
        {...attributes}
        {...listeners}
        layout={cardLayoutFor(aspect)}
        frameClassName="h-full bg-card touch-pan-y"
        onClick={() => onOpen(group.id)}
        name={group.name}
        description={count}
        thumbnail={<GroupMosaic thumbnails={thumbnails} placeholders={placeholders} aspect={aspect} className="h-full w-full" />}
      >
        {presetName && (
          <div className="mt-auto flex items-center gap-1 text-meta text-muted-foreground">
            <Sparkles className="h-3 w-3" />
            {presetName}
          </div>
        )}
      </WorldCardShell>
    );
  }

  const tile = (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={cn(
        'group relative rounded-lg overflow-hidden border-2 border-border transition-opacity touch-pan-y',
        'cursor-pointer hover:opacity-90',
        fill ? 'h-full w-full' : 'h-48 w-full',
      )}
      onClick={() => onOpen(group.id)}
    >
      {face}
      {!compact && (
        <div
          data-folder-title
          className={cn('absolute bottom-0 left-0 right-0 p-2 pt-8 flex items-end gap-2', TITLE_SCRIM)}
        >
          <GroupIcon className="h-5 w-5 shrink-0 text-white" />
          <OverlayTitle name={group.name} className="min-w-0 flex-1" />
          <span className="shrink-0 text-meta text-white/70">{group.members.length}</span>
        </div>
      )}
    </div>
  );

  // A small folder tile keeps only the face, so its name and count reach the player as a tip.
  return compact ? <Tip tip={`${group.name} · ${count}`}>{tile}</Tip> : tile;
}
