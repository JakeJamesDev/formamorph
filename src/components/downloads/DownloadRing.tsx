import { TriangleAlert } from 'lucide-react';
import type { DownloadActivity } from '@/lib/downloads/downloads';
import { cn } from '@/lib/utils';

const RADIUS = 18.5;

/**
 * The combined progress on a round, positioned button, and a red dot after a failure. It takes no room. The ring
 * goes around the button, or with `inside` along the edge within a filled one. `warns` puts the warning icon in
 * the dot, for a button that keeps its own icon.
 */
export function DownloadRing({ activity: { downloading, failed, percent }, inside, warns }: {
  activity: DownloadActivity;
  inside?: boolean;
  warns?: boolean;
}) {
  return (
    <>
      {downloading && (
        <svg
          viewBox="0 0 40 40"
          fill="none"
          strokeWidth="2.5"
          aria-hidden
          data-download-ring={percent ?? ''}
          // The size of an icon in a Button is set by the button, so this one sets its own.
          className={cn('pointer-events-none absolute -rotate-90', inside ? 'inset-0 !h-full !w-full' : '-inset-1 !h-[calc(100%+0.5rem)] !w-[calc(100%+0.5rem)]')}
        >
          <circle cx="20" cy="20" r={RADIUS} className={inside ? 'stroke-primary-foreground/30' : 'stroke-border'} />
          {percent !== null && percent > 0 && (
            <circle
              cx="20" cy="20" r={RADIUS} strokeLinecap="round" pathLength={100} strokeDasharray={`${percent} 100`}
              className={cn('transition-[stroke-dasharray] motion-reduce:transition-none', inside ? 'stroke-primary-foreground' : 'stroke-primary')}
            />
          )}
        </svg>
      )}
      {failed && (
        <span
          aria-hidden
          data-download-failed=""
          className={cn(
            'pointer-events-none absolute -right-0.5 -top-0.5 flex items-center justify-center rounded-full border-2 border-background bg-destructive text-destructive-foreground',
            warns ? 'h-5 w-5' : 'h-3.5 w-3.5',
          )}
        >
          {warns && <TriangleAlert className="!h-2.5 !w-2.5" />}
        </span>
      )}
    </>
  );
}
