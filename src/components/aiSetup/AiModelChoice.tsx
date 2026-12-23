import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Hint, Meta } from '@/components/ui/typography';
import { cn } from '@/lib/utils';
import { downloadBytes, formatModelSize, type LocalModelInfo } from '@/lib/localModels';
import { fmtGB } from '@/lib/useVramStats';
import { useSettings } from '@/contexts/SettingsContext';
import { StoryCard } from '@/components/road/StoryCard';
import { openRoadScene } from '@/components/road/roadSceneStore';
import { isPledged } from '@/components/road/useDemoAIOffer';
import { aiSetupLeadsWithHostedAi } from '@/lib/firstTimeFlow';
import { isSetupLeadSeen, markSetupLeadSeen } from '@/lib/firstTimeFlowStore';
import { sendFunnelStep } from '@/lib/funnel';
import { HOSTED_AI_AVAILABLE } from '@/lib/hostedAi/hostedUrls';
import { startAiSetupDownload } from '@/lib/aiSetup/aiSetupStore';
import type { ModelFit } from './useModelFit';

/** The Formamorph AI lead. Its first show on this device writes its seen record and shown step. */
function SetupLead({ className }: { className?: string }) {
  const { t } = useTranslation('game');
  useEffect(() => {
    if (isSetupLeadSeen()) return;
    markSetupLeadSeen();
    sendFunnelStep('setup_offer_shown');
  }, []);
  return (
    <StoryCard
      testId="ai-setup-lead"
      className={className}
      title={t(($) => $.game.aiSetupGate.leadTitle)}
      body={t(($) => $.game.aiSetupGate.leadBody)}
      onAction={() => openRoadScene('setup')}
    />
  );
}

/** A model's row in the setup list: what it is, what it costs, and one line on how it writes. */
function ModelRow({ model, recommended, dimmed }: {
  model: LocalModelInfo;
  recommended?: boolean;
  dimmed?: boolean;
}) {
  const { t } = useTranslation('game');
  return (
    <div className={cn(
      'flex items-start justify-between gap-3 rounded-md border border-border p-3',
      recommended && 'border-primary/50 bg-primary/5',
      // Dimmed, not disabled: a warning the player can overrule on their own hardware.
      dimmed && 'opacity-55',
    )}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-label font-medium">{model.name}</span>
          {recommended && <Badge>{t(($) => $.game.aiSetupGate.recommended)}</Badge>}
          {model.reasoning && <Badge variant="outline">{t(($) => $.game.aiSetupGate.reasoning)}</Badge>}
          {model.projector && <Badge variant="outline">{t(($) => $.game.aiSetupGate.vision)}</Badge>}
        </div>
        <div className="text-meta text-muted-foreground">
          {model.params} · {model.quant} · {formatModelSize(downloadBytes(model))}
        </div>
        <Hint className="mt-1">{model.note}</Hint>
      </div>
      <Button size="sm" variant={recommended ? 'default' : 'outline'} className="shrink-0" onClick={() => startAiSetupDownload(model)}>
        {t(($) => $.game.aiSetupGate.download)}
      </Button>
    </div>
  );
}

/** One titled block of the fit-grouped list. Renders nothing when its group is empty. */
function Section({ title, helper, models, recommendedId, dimmed }: {
  title: string;
  helper?: string;
  models: LocalModelInfo[];
  recommendedId?: string;
  dimmed?: boolean;
}) {
  if (models.length === 0) return null;
  return (
    <div className="space-y-2">
      <div>
        <div className="text-meta font-medium uppercase tracking-wide text-muted-foreground">{title}</div>
        {helper && <Hint>{helper}</Hint>}
      </div>
      <div className="space-y-2">
        {models.map((m) => (
          <ModelRow key={m.id} model={m} recommended={m.id === recommendedId} dimmed={dimmed} />
        ))}
      </div>
    </div>
  );
}

/**
 * The model choice: the low-VRAM Formamorph AI card, the GPU line, and the recommended model or the full
 * list grouped by fit. A choice starts the shared download. The full list fills a fixed-height flex column.
 */
export function AiModelChoice({ fit, showAll, onShowAll }: {
  fit: ModelFit;
  showAll: boolean;
  onShowAll: () => void;
}) {
  const { t } = useTranslation('game');
  const { hostedAi } = useSettings();
  const { groups, gpu, tierLabel } = fit;
  const recommended = groups.recommended;
  const leadsWithHostedAi = aiSetupLeadsWithHostedAi({
    vramClass: fit.vramClass, hostedAvailable: HOSTED_AI_AVAILABLE, pledged: isPledged(hostedAi),
  });
  const detected = gpu?.name && gpu.totalMB ? (
    <Meta as="p">
      {tierLabel
        ? t(($) => $.game.aiSetupGate.detectedWithClass, { gpu: gpu.name, gb: fmtGB(gpu.totalMB), tier: tierLabel })
        : t(($) => $.game.aiSetupGate.detected, { gpu: gpu.name, gb: fmtGB(gpu.totalMB) })}
    </Meta>
  ) : null;

  return (
    <>
      {leadsWithHostedAi && <SetupLead className={cn(showAll && 'shrink-0')} />}
      {!showAll ? (
        <div className="space-y-3">
          {detected}
          {recommended && <ModelRow model={recommended} recommended />}
          <Button variant="link" className="h-auto p-0 text-helper" onClick={onShowAll}>
            {t(($) => $.game.aiSetupGate.showAllModels)}
          </Button>
        </div>
      ) : (
        <>
          <div className="shrink-0">{detected}</div>
          {/* Its own scroller: the full list is taller than any viewport, and a dialog that grows past
              the screen clips its own buttons off the bottom. */}
          <ScrollArea data-testid="model-list-scroll" className="-mr-3 min-h-0 flex-1 pr-3">
            <div className="space-y-5">
              <Section
                title={t(($) => $.game.aiSetupGate.bestForGpu)}
                models={groups.bestFit}
                recommendedId={recommended?.id}
              />
              <Section
                title={t(($) => $.game.aiSetupGate.alsoFits)}
                helper={t(($) => $.game.aiSetupGate.alsoFitsHelper)}
                models={groups.alsoFits}
              />
              <Section
                title={t(($) => $.game.aiSetupGate.tooBig)}
                helper={t(($) => $.game.aiSetupGate.tooBigHelper)}
                models={groups.tooBig}
                dimmed
              />
            </div>
          </ScrollArea>
        </>
      )}
    </>
  );
}
