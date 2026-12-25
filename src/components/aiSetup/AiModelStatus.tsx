import { useTranslation } from 'react-i18next';
import { Check, Loader2, Pause, TriangleAlert } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { FieldError, Meta } from '@/components/ui/typography';
import { downloadPercent, isAiSetupStopped, useAiSetup } from '@/lib/aiSetup/aiSetupStore';
import { AiModelAction } from './AiModelProgress';
import { downloadAmount } from './downloadAmount';

/** The picked model's name, its one action, its bar and one line of text. One height in every state. */
export function AiModelStatus() {
  const { t } = useTranslation('game');
  const setup = useAiSetup();
  const { phase, picked, progress, paused, failed, error } = setup;
  const stopped = isAiSetupStopped(setup);
  const name = picked?.name ?? t(($) => $.game.setup.ai.yourModel);
  const pct = phase === 'loading' || phase === 'ready' || failed === 'load' ? 100 : downloadPercent(progress);
  const amount = progress && downloadAmount(t, progress);

  const state = phase === 'ready' ? t(($) => $.game.aiSetupGate.modelReady)
    : phase === 'loading' ? t(($) => $.game.aiSetupGate.titleLoading)
    : !stopped ? t(($) => $.game.aiSetupGate.titleDownloadingNamed, { name })
    : paused ? t(($) => $.game.aiSetupGate.titleDownloadPaused)
    : failed === 'load' ? t(($) => $.game.aiSetupGate.titleEngineDown) : t(($) => $.game.aiSetupGate.titleDownloadStopped);

  const withDetail = (detail: string | null) => (detail ? t(($) => $.game.setup.ai.stateDetail, { state, detail }) : state);

  const Icon = phase === 'ready' ? Check : !stopped ? Loader2 : paused ? Pause : TriangleAlert;
  const iconClass = phase === 'ready' ? 'text-success' : !stopped ? 'animate-spin text-muted-foreground' : paused ? 'text-muted-foreground' : 'text-destructive';

  return (
    <div className="space-y-2">
      <div className="flex min-h-9 items-center gap-2">
        <Icon aria-hidden className={`size-4 shrink-0 ${iconClass}`} />
        <span className="min-w-0 flex-1 truncate text-label font-medium">{name}</span>
        <AiModelAction />
      </div>
      <Progress
        className="h-2"
        value={pct}
        aria-label={t(($) => $.game.downloads.progressLabel, { name })}
        aria-valuenow={pct}
        aria-valuetext={phase === 'downloading' || (stopped && failed !== 'load') ? amount ?? undefined : state}
      />
      {/* Two lines of room, so an error never moves what is above it. */}
      <div className="min-h-[2lh] text-helper">
        {stopped && !paused
          ? <FieldError className="line-clamp-2 [overflow-wrap:anywhere]">{withDetail(error)}</FieldError>
          : (
            <Meta as="p" className="tabular-nums">
              {phase === 'loading' ? t(($) => $.game.aiSetupGate.downloadCompleteLoading)
                : phase === 'ready' ? t(($) => $.game.setup.ai.loaded)
                : paused ? withDetail(amount) : amount}
            </Meta>
          )}
      </div>
      {/* Says each change of state. The bar holds the numbers, which change too often to say. */}
      <span role="status" className="sr-only">{state}</span>
    </div>
  );
}
