import { useTranslation } from 'react-i18next';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { FieldError, Hint } from '@/components/ui/typography';
import { formatModelSize } from '@/lib/localModels';
import { cancelLocalDownload } from '@/lib/imageGen/desktop';
import { downloadPercent, isAiSetupStopped, startAiSetupDownload, useAiSetup } from '@/lib/aiSetup/aiSetupStore';

/**
 * The shared download's state: its failure, and in a flow the progress with Pause, Resume or Retry, the loading
 * step or the ready step. The download and loading steps are the same height, so a step change moves nothing below.
 */
export function AiModelProgress({ inFlow }: {
  /** The window shows the download walk; otherwise only the failure. */
  inFlow: boolean;
}) {
  const { t } = useTranslation('game');
  const setup = useAiSetup();
  const { phase, picked, progress, paused, error } = setup;
  const pct = downloadPercent(progress);
  const stopped = isAiSetupStopped(setup);

  return (
    <>
      {error && <FieldError className="[overflow-wrap:anywhere]">{error}</FieldError>}
      {!inFlow ? null : phase === 'ready' ? (
        <div className="flex items-center gap-3 rounded-md border border-border p-3">
          <CheckCircle2 className="h-5 w-5 text-success" />
          <Hint as="div">{t(($) => $.game.aiSetupGate.runsLocally)}</Hint>
        </div>
      ) : (
        <div className="space-y-2">
          {(progress || phase === 'loading') && <Progress value={phase === 'loading' ? 100 : pct} />}
          <div className="flex min-h-9 items-center justify-between gap-3 text-meta text-muted-foreground">
            {phase === 'loading' ? (
              <span className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                {t(($) => $.game.aiSetupGate.downloadCompleteLoading)}
              </span>
            ) : (
              <>
                <span>
                  {progress && <>{formatModelSize(progress.received)} / {formatModelSize(progress.total)} ({pct}%)</>}
                </span>
                {stopped && picked ? (
                  <Button size="sm" variant="outline" onClick={() => { void startAiSetupDownload(picked); }}>
                    {paused ? t(($) => $.game.aiSetupGate.resume) : t(($) => $.game.aiSetupGate.retry)}
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => cancelLocalDownload()}>{t(($) => $.game.aiSetupGate.pause)}</Button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
