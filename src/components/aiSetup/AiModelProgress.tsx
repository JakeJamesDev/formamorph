import { useTranslation } from 'react-i18next';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { FieldError, Hint } from '@/components/ui/typography';
import { formatModelSize } from '@/lib/localModels';
import { cancelLocalDownload } from '@/lib/imageGen/desktop';
import { downloadPercent, useAiSetup } from '@/lib/aiSetup/aiSetupStore';

/**
 * The shared download's state: its failure, and in a flow the progress with Pause, the loading step or the
 * ready step. A paused or failed download resumes from the model's Download button.
 */
export function AiModelProgress({ inFlow }: {
  /** The window shows the download walk; otherwise only the failure. */
  inFlow: boolean;
}) {
  const { t } = useTranslation('game');
  const { phase, progress, error } = useAiSetup();
  const pct = downloadPercent(progress);

  return (
    <>
      {error && <FieldError>{error}</FieldError>}
      {!inFlow ? null : phase === 'downloading' ? (
        <div className="space-y-2">
          <Progress value={pct} />
          <div className="flex items-center justify-between text-meta text-muted-foreground">
            <span>
              {formatModelSize(progress?.received ?? 0)} / {formatModelSize(progress?.total ?? 0)} ({pct}%)
            </span>
            <Button size="sm" variant="ghost" onClick={() => cancelLocalDownload()}>{t(($) => $.game.aiSetupGate.pause)}</Button>
          </div>
          <Hint>{t(($) => $.game.aiSetupGate.closeWhileDownloading)}</Hint>
        </div>
      ) : phase === 'loading' ? (
        <div className="space-y-2">
          <div className="flex items-center gap-3 rounded-md border border-border p-3">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            <Hint as="div">{t(($) => $.game.aiSetupGate.downloadCompleteLoading)}</Hint>
          </div>
          <Hint>{t(($) => $.game.aiSetupGate.closeWhileLoading)}</Hint>
        </div>
      ) : phase === 'ready' ? (
        <div className="flex items-center gap-3 rounded-md border border-border p-3">
          <CheckCircle2 className="h-5 w-5 text-success" />
          <Hint as="div">{t(($) => $.game.aiSetupGate.runsLocally)}</Hint>
        </div>
      ) : null}
    </>
  );
}
