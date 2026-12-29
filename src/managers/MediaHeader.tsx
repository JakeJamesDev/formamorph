import { useId, useState, type ReactNode } from 'react';
import { ArrowDownWideNarrow, Check, ImageDown, Layers, ListFilter, Loader2, SquareStack, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { optimizeImagesTip } from '@/components/editor/appBarCopy';
import { HintInfo } from '@/components/SettingsRows';
import { BAND_FILL, publishSizeInfo } from '@/components/editor/IssuesInstrument';
import { MENU_ROW } from '@/components/menuRow';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tip } from '@/components/ui/tooltip';
import { Meta } from '@/components/ui/typography';
import { MEDIA_FILTERS, type MediaFilter, type MediaGrouping } from '@/lib/mediaIndex';
import { formatPublishBytes, PUBLISH_LIMITS, publishSizeBand } from '@/lib/publishLimits';
import { cn } from '@/lib/utils';

/** The world's worker-measured publish size against the limit, thin enough for the header row. */
export function MediaPublishMeter({ bytes }: { bytes: number | null }) {
  const { t } = useTranslation('editor');
  const labelId = useId();
  const limit = PUBLISH_LIMITS.world;
  const { band, ratio } = publishSizeBand(bytes ?? 0, limit);
  const readout = bytes === null ? t(($) => $.editor.mediaHeader.measuring) : `${formatPublishBytes(bytes)} / ${formatPublishBytes(limit)}`;
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-1">
        <span id={labelId} className="min-w-0 text-meta font-medium hyphens-auto break-words max-[480px]:sr-only">{t(($) => $.editor.mediaHeader.publishSize)}</span>
        <HintInfo field={t(($) => $.editor.mediaHeader.publishSize)}>{publishSizeInfo()}</HintInfo>
        <Meta className="ml-auto shrink-0 tabular-nums">{readout}</Meta>
      </div>
      <div
        role="meter"
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(bytes ?? 0, limit)}
        aria-valuetext={readout}
        data-band={bytes === null ? undefined : band}
        className="mt-1 h-1 w-full overflow-hidden rounded-full bg-secondary"
      >
        {bytes !== null && <div className={cn('h-full rounded-full', BAND_FILL[band])} style={{ width: `${ratio * 100}%` }} />}
      </div>
    </div>
  );
}

function IconToggle({ label, pressed, onClick, children }: { label: string; pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Tip tip={label}>
      <Button
        type="button"
        variant={pressed ? 'secondary' : 'ghost'}
        size="icon"
        aria-label={label}
        aria-pressed={pressed}
        onClick={onClick}
        className="h-9 w-9 shrink-0"
      >
        {children}
      </Button>
    </Tip>
  );
}

/** The filter popover's button: it names the active filter in place of its tooltip. */
function FilterMenu({ filter, onChange }: { filter: MediaFilter; onChange: (filter: MediaFilter) => void }) {
  const { t } = useTranslation('editor');
  const [open, setOpen] = useState(false);
  const active = filter !== 'all';
  const activeLabel = MEDIA_FILTERS.find((f) => f.value === filter)?.label;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild pressOpen>
        <Button
          type="button"
          variant={active ? 'secondary' : 'ghost'}
          size="icon"
          aria-label={active ? t(($) => $.editor.mediaHeader.filterActive, { filter: activeLabel }) : t(($) => $.editor.mediaHeader.filter)}
          className={cn('h-9 shrink-0', active ? 'w-auto max-w-[8.5rem] gap-1 px-2' : 'w-9')}
        >
          <ListFilter className="h-4 w-4 shrink-0" />
          {active && <span className="truncate text-meta">{activeLabel}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-52 p-1">
        {MEDIA_FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            className={MENU_ROW}
            aria-pressed={filter === f.value}
            onClick={() => { onChange(f.value); setOpen(false); }}
          >
            <Check className={cn('h-4 w-4 shrink-0', filter !== f.value && 'invisible')} />
            {f.label}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/** Null = idle; 'scanning' = measuring before the choice dialog; then the live per-image encode progress. */
export interface OptimizeControl {
  progress: { done: number; total: number } | 'scanning' | null;
  onRun: () => void;
  /** Why the action is blocked, or null when it is allowed. */
  blocked?: string | null;
}

/** Optimize Images: a spinner on the icon and the count in the tooltip while it runs. */
function OptimizeButton({ progress, onRun, blocked }: OptimizeControl) {
  const { t } = useTranslation('editor');
  const running = progress !== null || !!blocked;
  const tip = blocked ? blocked : progress === null ? optimizeImagesTip()
    : progress === 'scanning' ? t(($) => $.editor.mediaHeader.scanning)
    : t(($) => $.editor.mediaHeader.optimizing, { done: progress.done, total: progress.total });
  // aria-disabled keeps pointer events, so the tooltip shows the progress.
  return (
    <Tip tip={tip}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-9 w-9 shrink-0 aria-disabled:opacity-50"
        aria-label={t(($) => $.editor.mediaHeader.optimizeImages)}
        aria-disabled={running}
        aria-busy={progress !== null}
        onClick={() => { if (!running) onRun(); }}
      >
        {progress !== null ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageDown className="h-4 w-4" />}
      </Button>
    </Tip>
  );
}

/** The Media tab's header row: the Publish Size meter, then grouping, Largest First, the filter and Optimize Images. */
export function MediaHeader({ publishMeter, grouping, onGroupingChange, largestFirst, onLargestFirstChange, filter, onFilterChange, optimize }: {
  /** The Publish Size meter. */
  publishMeter: ReactNode;
  grouping: MediaGrouping;
  onGroupingChange: (grouping: MediaGrouping) => void;
  largestFirst: boolean;
  onLargestFirstChange: (largestFirst: boolean) => void;
  filter: MediaFilter;
  onFilterChange: (filter: MediaFilter) => void;
  optimize: OptimizeControl;
}) {
  const { t } = useTranslation('editor');
  const byType = grouping === 'type';
  return (
    <div className="flex flex-shrink-0 items-center gap-1" data-media-header>
      {publishMeter}
      <IconToggle
        label={t(($) => $.editor.mediaHeader.groupByType)}
        pressed={byType}
        onClick={() => onGroupingChange(byType ? 'parent' : 'type')}
      >
        <Layers className="h-4 w-4" />
      </IconToggle>
      <IconToggle label={t(($) => $.editor.mediaHeader.largestFirst)} pressed={largestFirst} onClick={() => onLargestFirstChange(!largestFirst)}>
        <ArrowDownWideNarrow className="h-4 w-4" />
      </IconToggle>
      <FilterMenu filter={filter} onChange={onFilterChange} />
      <OptimizeButton {...optimize} />
    </div>
  );
}

/** The Media tab's footer actions: Import Media and New Layered Image. */
export function MediaListActions({ onImport, onNewLayered }: {
  /** Raises Import Media's file picker. */
  onImport: () => void;
  onNewLayered: () => void;
}) {
  const { t } = useTranslation('editor');
  return (
    <>
      <Button type="button" variant="outline" onClick={onImport}>
        <Upload className="mr-1 h-4 w-4" />{t(($) => $.editor.mediaHeader.importMedia)}
      </Button>
      <Button type="button" variant="outline" onClick={onNewLayered}>
        <SquareStack className="mr-1 h-4 w-4" />{t(($) => $.editor.mediaHeader.newLayeredImage)}
      </Button>
    </>
  );
}
