import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import type { LocalModelInfo } from '@/lib/localModels';
import { startAiSetupDownload } from '@/lib/aiSetup/aiSetupStore';
import { DetectedGpu, HostedAiLead, ModelFacts, ModelSections } from './AiModelParts';
import type { ModelFit } from './useModelFit';

/** A model's row in the setup list, with its own Download. */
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
      <ModelFacts model={model} recommended={recommended} />
      <Button size="sm" variant={recommended ? 'default' : 'outline'} className="shrink-0" onClick={() => startAiSetupDownload(model)}>
        {t(($) => $.game.aiSetupGate.download)}
      </Button>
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
  const { recommended } = fit.groups;
  return (
    <>
      <HostedAiLead fit={fit} className={cn(showAll && 'shrink-0')} />
      {!showAll ? (
        <div className="space-y-3">
          <DetectedGpu fit={fit} />
          {recommended && <ModelRow model={recommended} recommended />}
          <Button variant="link" className="h-auto p-0 text-helper" onClick={onShowAll}>
            {t(($) => $.game.aiSetupGate.showAllModels)}
          </Button>
        </div>
      ) : (
        <>
          <div className="shrink-0"><DetectedGpu fit={fit} /></div>
          {/* Its own scroller: the full list is taller than any viewport, and a dialog that grows past
              the screen clips its own buttons off the bottom. */}
          <ScrollArea data-testid="model-list-scroll" className="-mr-3 min-h-0 flex-1 pr-3">
            <ModelSections
              groups={fit.groups}
              row={(model, { recommended: best, tooBig }) => <ModelRow key={model.id} model={model} recommended={best} dimmed={tooBig} />}
            />
          </ScrollArea>
        </>
      )}
    </>
  );
}
