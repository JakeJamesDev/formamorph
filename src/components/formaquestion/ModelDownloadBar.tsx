import { useTranslation } from 'react-i18next';
import { Progress } from '@/components/ui/progress';
import { Meta } from '@/components/ui/typography';
import type { EmbeddingLoadProgress } from '@/lib/embeddingModelState';
import { cn } from '@/lib/utils';

export const MB = 1048576;

/** Whole megabytes, for download sizes. */
export const toMegabytes = (bytes: number): number => Math.round(bytes / MB);

/** The progress bar of a download, with the megabytes loaded. */
export function ModelDownloadBar({ progress, label, amount, note }: {
  progress: EmbeddingLoadProgress | null;
  /** Names the bar where several show at once. */
  label?: string;
  /** Words the megabytes another way. */
  amount?: (loaded: number, total: number) => string;
  /** Says why it downloads, before the bar. It takes a line of its own where the bar would get too short. */
  note?: string;
}) {
  const { t } = useTranslation('game');
  const known = progress !== null && progress.total > 0;
  const bar = (
    <div className={cn('flex items-center gap-2', note && 'min-w-40 flex-1')}>
      <Progress className="h-2 flex-1" aria-label={label ?? t(($) => $.game.modelDownloadBar.label)} value={known ? (progress.loaded / progress.total) * 100 : 0} />
      <Meta className="whitespace-nowrap">
        {known
          ? amount?.(progress.loaded, progress.total)
            ?? t(($) => $.game.modelDownloadBar.megabytes, { loaded: toMegabytes(progress.loaded), total: toMegabytes(progress.total) })
          : t(($) => $.game.modelDownloadBar.preparing)}
      </Meta>
    </div>
  );
  return note ? <div className="flex flex-wrap items-center gap-x-2"><Meta>{note}</Meta>{bar}</div> : bar;
}
