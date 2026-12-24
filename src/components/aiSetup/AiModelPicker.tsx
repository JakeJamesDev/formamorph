import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { choiceRowClass } from '@/components/game/setupChoiceRow';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { LocalModelInfo } from '@/lib/localModels';
import { cn } from '@/lib/utils';
import { DetectedGpu, HostedAiLead, ModelFacts, ModelSections } from './AiModelParts';
import type { ModelFit } from './useModelFit';

function PickRow({ model, selected, recommended, tooBig }: { model: LocalModelInfo; selected: boolean; recommended: boolean; tooBig: boolean }) {
  const id = useId();
  return (
    // Dimmed, not disabled: the player can overrule the warning on their own hardware.
    <label htmlFor={id} className={cn(choiceRowClass(selected), tooBig && !selected && 'opacity-55')}>
      <span className="flex h-[1lh] items-center text-label">
        <RadioGroupItem value={model.id} id={id} aria-labelledby={`${id}-name`} />
      </span>
      <ModelFacts model={model} recommended={recommended} nameId={`${id}-name`} />
    </label>
  );
}

/**
 * The model choice as an answer: it shows the picked model, or the full list as radio rows. The caller starts
 * the download. The list toggle stays last, so it keeps its place in a panel that grows upward.
 */
export function AiModelPicker({ fit, value, onChange }: { fit: ModelFit; value: LocalModelInfo; onChange: (model: LocalModelInfo) => void }) {
  const { t } = useTranslation('game');
  const [showAll, setShowAll] = useState(false);
  const { groups } = fit;
  const pick = (id: string) => {
    const model = [...groups.bestFit, ...groups.alsoFits, ...groups.tooBig].find((m) => m.id === id);
    if (model) onChange(model);
  };
  return (
    <div className="space-y-3">
      <HostedAiLead fit={fit} />
      {showAll ? (
        <ScrollArea data-testid="model-list-scroll" className="-mr-3 h-[min(20rem,34dvh)] pr-3">
          <RadioGroup aria-label={t(($) => $.game.setup.ai.modelList)} value={value.id} onValueChange={pick}>
            <ModelSections
              groups={groups}
              row={(model, facts) => <PickRow key={model.id} model={model} selected={model.id === value.id} {...facts} />}
            />
          </RadioGroup>
        </ScrollArea>
      ) : (
        <div className="rounded-lg border border-primary/50 bg-primary/5 p-3">
          <ModelFacts model={value} recommended={value.id === groups.recommended?.id} />
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <Button variant="link" className="h-auto p-0 text-helper" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? t(($) => $.game.aiSetupGate.showFewerModels) : t(($) => $.game.aiSetupGate.showAllModels)}
        </Button>
        <DetectedGpu fit={fit} />
      </div>
    </div>
  );
}
