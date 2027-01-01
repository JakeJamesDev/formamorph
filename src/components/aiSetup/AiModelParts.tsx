import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Hint, Meta } from '@/components/ui/typography';
import { useSettings } from '@/contexts/SettingsContext';
import { StoryCard } from '@/components/road/StoryCard';
import { openRoadScene } from '@/components/road/roadSceneStore';
import { isPledged } from '@/components/road/useDemoAIOffer';
import { aiSetupLeadsWithHostedAi } from '@/lib/firstTimeFlow';
import { isSetupLeadSeen, markSetupLeadSeen } from '@/lib/firstTimeFlowStore';
import { sendFunnelStep } from '@/lib/funnel';
import { PATREON_OFFERS_ENABLED } from '@/lib/featureFlags';
import { HOSTED_AI_AVAILABLE } from '@/lib/hostedAi/hostedUrls';
import { downloadBytes, formatModelSize, type LocalModelInfo } from '@/lib/localModels';
import { fmtGB } from '@/lib/useVramStats';
import type { ModelFit } from './useModelFit';

/** The Formamorph AI card's first show on this device writes its seen record and shown step. */
function LeadCard({ className }: { className?: string }) {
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

/** The Formamorph AI card, for a computer with little GPU memory and a player it can be offered to. */
export function HostedAiLead({ fit, className }: { fit: ModelFit; className?: string }) {
  const { hostedAi } = useSettings();
  const leads = aiSetupLeadsWithHostedAi({
    vramClass: fit.vramClass, hostedAvailable: PATREON_OFFERS_ENABLED && HOSTED_AI_AVAILABLE, pledged: isPledged(hostedAi),
  });
  return leads ? <LeadCard className={className} /> : null;
}

/** The GPU the list is sized to. Empty when none was read. */
export function DetectedGpu({ fit: { gpu, tierLabel } }: { fit: ModelFit }) {
  const { t } = useTranslation('game');
  if (!gpu?.name || !gpu.totalMB) return null;
  return (
    <Meta as="p">
      {tierLabel
        ? t(($) => $.game.aiSetupGate.detectedWithClass, { gpu: gpu.name, gb: fmtGB(gpu.totalMB), tier: tierLabel })
        : t(($) => $.game.aiSetupGate.detected, { gpu: gpu.name, gb: fmtGB(gpu.totalMB) })}
    </Meta>
  );
}

/** What a model is, what it costs, and one line on how it writes. */
export function ModelFacts({ model, recommended, nameId }: { model: LocalModelInfo; recommended?: boolean; nameId?: string }) {
  const { t } = useTranslation('game');
  return (
    <span className="block min-w-0">
      <span className="flex flex-wrap items-center gap-2">
        <span id={nameId} className="text-label font-medium">{model.name}</span>
        {recommended && <Badge>{t(($) => $.game.aiSetupGate.recommended)}</Badge>}
        {model.reasoning && <Badge variant="outline">{t(($) => $.game.aiSetupGate.reasoning)}</Badge>}
        {model.projector && <Badge variant="outline">{t(($) => $.game.aiSetupGate.vision)}</Badge>}
      </span>
      <span className="block text-meta text-muted-foreground">
        {model.params} · {model.quant} · {formatModelSize(downloadBytes(model))}
      </span>
      <Hint as="span" className="mt-1 block">{model.note}</Hint>
    </span>
  );
}

/** One titled block of the fit-grouped list. Renders nothing when its group is empty. */
function Section({ title, helper, models, row }: {
  title: string;
  helper?: string;
  models: LocalModelInfo[];
  row: (model: LocalModelInfo) => ReactNode;
}) {
  if (models.length === 0) return null;
  return (
    <div className="space-y-2">
      <div>
        <div className="text-meta font-medium uppercase tracking-wide text-muted-foreground">{title}</div>
        {helper && <Hint>{helper}</Hint>}
      </div>
      <div className="space-y-2">{models.map(row)}</div>
    </div>
  );
}

/** Every catalog model, grouped by how it fits this computer. `tooBig` marks the ones past its GPU. */
export function ModelSections({ groups, row }: {
  groups: ModelFit['groups'];
  row: (model: LocalModelInfo, facts: { recommended: boolean; tooBig: boolean }) => ReactNode;
}) {
  const { t } = useTranslation('game');
  const rowOf = (tooBig: boolean) => (model: LocalModelInfo) => row(model, { recommended: model.id === groups.recommended?.id, tooBig });
  return (
    <div className="space-y-5">
      <Section title={t(($) => $.game.aiSetupGate.bestForGpu)} models={groups.bestFit} row={rowOf(false)} />
      <Section
        title={t(($) => $.game.aiSetupGate.alsoFits)}
        helper={t(($) => $.game.aiSetupGate.alsoFitsHelper)}
        models={groups.alsoFits}
        row={rowOf(false)}
      />
      <Section
        title={t(($) => $.game.aiSetupGate.tooBig)}
        helper={t(($) => $.game.aiSetupGate.tooBigHelper)}
        models={groups.tooBig}
        row={rowOf(true)}
      />
    </div>
  );
}
