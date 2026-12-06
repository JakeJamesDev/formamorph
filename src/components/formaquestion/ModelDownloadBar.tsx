import { useTranslation } from 'react-i18next';
import { Progress } from '@/components/ui/progress';
import { Meta } from '@/components/ui/typography';
import type { EmbeddingLoadProgress } from '@/lib/embeddingWorkerClient';

const MB = 1048576;

/** Whole megabytes, for download sizes. */
export const toMegabytes = (bytes: number): number => Math.round(bytes / MB);

/** The progress bar of the embedding model download, with the megabytes loaded. */
export function ModelDownloadBar({ progress }: { progress: EmbeddingLoadProgress | null }) {
  const { t } = useTranslation('game');
  const known = progress !== null && progress.total > 0;
  return (
    <div className="flex items-center gap-2">
      <Progress className="h-2 flex-1" aria-label={t(($) => $.game.modelDownloadBar.label)} value={known ? (progress.loaded / progress.total) * 100 : 0} />
      <Meta className="whitespace-nowrap">
        {known
          ? t(($) => $.game.modelDownloadBar.megabytes, { loaded: toMegabytes(progress.loaded), total: toMegabytes(progress.total) })
          : t(($) => $.game.modelDownloadBar.preparing)}
      </Meta>
    </div>
  );
}
