import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tip } from '@/components/ui/tooltip';
import { useDownloadActivity, useDownloadItems, useDownloadsSource, useOpenDownloads } from '@/lib/downloads/downloadsApp';
import type { DownloadId, DownloadItem, Downloads } from '@/lib/downloads/downloads';
import { cn } from '@/lib/utils';
import { activityName, downloadCopy } from './downloadCopy';
import { DownloadAction, DownloadStatus } from './DownloadRow';
import { DownloadRing } from './DownloadRing';

const isCurrent = (item: DownloadItem) => item.phase === 'downloading' || item.phase === 'failed';

/**
 * What runs and what failed, and the way to the list. A row stays until the popover closes. The way to the list
 * is beside the circle and each new row takes the far end, so nothing in the popover moves.
 */
function CircleRows({ source, onManage, onPresent }: {
  source: Downloads;
  onManage: () => void;
  onPresent: (present: boolean) => void;
}) {
  const { t } = useTranslation('game');
  const items = useDownloadItems(source);
  const [ids, setIds] = useState<readonly DownloadId[]>([]);
  const started = items.filter((item) => isCurrent(item) && !ids.includes(item.id)).map((item) => item.id);
  if (started.length > 0) setIds([...ids, ...started]);
  // A download's size can be unknown until a view asks for it.
  useEffect(() => { source.refresh(); }, [source]);
  useEffect(() => {
    onPresent(true);
    return () => onPresent(false);
  }, [onPresent]);
  return (
    <>
      <Button variant="ghost" className="w-full shrink-0 rounded-none border-0" onClick={onManage}>{t(($) => $.game.downloads.circle.manage)}</Button>
      {ids.map((id) => {
        const item = items.find((each) => each.id === id);
        return item && (
          <div key={id} role="group" aria-label={downloadCopy(id).name} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="truncate text-label font-medium">{downloadCopy(id).name}</div>
              <DownloadStatus item={item} />
            </div>
            <DownloadAction marksDone item={item} onDownload={() => source.download(id)} onCancel={() => source.cancel(id)} />
          </div>
        );
      })}
    </>
  );
}

/* eslint-disable no-restricted-syntax -- class names and sides. `HEADER_REACH` in PanelRail.tsx holds the game circle's width and margin. */
const PLACE = {
  menu: {
    margin: 'mr-3',
    variant: 'secondary',
    button: 'h-12 w-12 border-transparent shadow-lg',
    icon: '!h-6 !w-6',
    side: 'top',
    inside: false,
  },
  game: { margin: 'mr-2', variant: 'default', button: 'h-10 w-10', icon: '!h-5 !w-5', side: 'bottom', inside: true },
} as const;
/* eslint-enable no-restricted-syntax */

/**
 * The circle that shows while something downloads and after a failure the player has not seen. It is left of
 * the positioned row it is in and takes no room there, so the row stays still when it comes or goes.
 */
export function DownloadsCircleView({ source, place, onManage }: {
  source: Downloads;
  place: keyof typeof PLACE;
  /** Opens the full list. */
  onManage: () => void;
}) {
  const activity = useDownloadActivity(source);
  const [open, setOpen] = useState(false);
  // The popover fades out after it closes, and its circle stays for that long.
  const [present, setPresent] = useState(false);
  const { margin, variant, button, icon, side, inside } = PLACE[place];
  if (!activity.shown && !open && !present) return null;
  const change = (next: boolean) => {
    setOpen(next);
    if (!next) source.markFailuresSeen();
  };
  const Icon = activity.failed ? TriangleAlert : Download;
  return (
    <div className={cn('absolute right-full top-1/2 -translate-y-1/2', margin)}>
      <Popover open={open} onOpenChange={change}>
        <Tip tip={activityName(activity)}>
          <PopoverTrigger asChild>
            <Button variant={variant} className={cn('relative rounded-full p-0', button)}>
              <Icon className={icon} />
              <DownloadRing inside={inside} activity={activity} />
            </Button>
          </PopoverTrigger>
        </Tip>
        <PopoverContent
          align="end"
          side={side}
          sideOffset={10}
          collisionPadding={12}
          aria-label={activityName(null)}
          // scroll-guard: allow popover-list: a few rows, which scroll only on a very low screen
          className="flex max-h-[var(--radix-popover-content-available-height)] w-96 max-w-[calc(100vw-1.5rem)] flex-col divide-y overflow-y-auto p-0 data-[side=top]:flex-col-reverse data-[side=top]:divide-y-reverse"
        >
          <CircleRows source={source} onPresent={setPresent} onManage={() => { change(false); onManage(); }} />
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** The circle over the app's own downloads. */
export function DownloadsCircle({ place }: { place: keyof typeof PLACE }) {
  return <DownloadsCircleView source={useDownloadsSource()} place={place} onManage={useOpenDownloads()} />;
}
