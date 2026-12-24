import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { downloadCopy } from '@/components/downloads/downloadCopy';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Hint } from '@/components/ui/typography';
import { SemanticModelStatus } from './SemanticModelStatus';
import type { SemanticModelChoice } from './useSemanticModelChoice';

/** The Semantic Model on one step: its switch, what it does, and its download. One height in every state. */
export function SemanticModelLine({ item, on, setOn, retry }: SemanticModelChoice) {
  const { t } = useTranslation('game');
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <Checkbox id={id} checked={on} onCheckedChange={(next) => setOn(next === true)} aria-describedby={`${id}-hint`} className="mt-0.5" />
      <div className="min-w-0 flex-1 space-y-1">
        <Label htmlFor={id}>{downloadCopy(item.id).name}</Label>
        <Hint id={`${id}-hint`}>{t(($) => $.game.setup.semanticModel.hint)}</Hint>
        <SemanticModelStatus item={item} on={on} retry={retry} />
      </div>
    </div>
  );
}
