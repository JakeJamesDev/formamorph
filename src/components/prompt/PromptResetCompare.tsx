import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GitCompare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { SurfaceIdName } from '@/components/ui/surface';
import { Tip } from '@/components/ui/tooltip';
import type { ChipVocabulary } from '@/lib/chipVocabulary';
import { cn } from '@/lib/utils';
import { PROMPT_BUTTON_SIZE, type PromptButtonSize } from './promptButtonSize';
import { PromptCompareDialog } from './PromptCompareDialog';
import { PromptResetButton } from './PromptResetButton';
import { resetCompareCopy } from './promptResetCompareCopy';

/**
 * Reset then Compare for one editable prompt, right-aligned. Both disable while the text equals the
 * default. The caller hides the pair on a built-in preset.
 */
export function PromptResetCompare({ name, value, defaultValue, onReset, vocabulary, surface, size = 'default', className }: {
  /** The full noun of the prompt, such as "Narration Prompt". The confirm and the compare title name it. */
  name: string;
  value: string;
  defaultValue: string;
  onReset: () => void;
  vocabulary: ChipVocabulary;
  /** The surface the compare dialog reports while open. */
  surface: SurfaceIdName;
  size?: PromptButtonSize;
  className?: string;
}) {
  const [comparing, setComparing] = useState(false);
  const edited = value !== defaultValue;
  useTranslation('game');
  const { reset, compare } = resetCompareCopy();
  return (
    <div className={cn('flex items-center justify-end gap-2', className)}>
      <PromptResetButton
        label={reset.label} title={reset.title(name)} hint={reset.hint} confirm={reset.confirm(name)}
        size={size} disabled={!edited} onReset={onReset}
      />
      <Tip tip={compare.hint}>
        <Button
          variant="outline" size={size} className={PROMPT_BUTTON_SIZE[size].button}
          aria-label={compare.name(name)} disabled={!edited} onClick={() => setComparing(true)}
        >
          <GitCompare className={PROMPT_BUTTON_SIZE[size].icon} aria-hidden /> {compare.label}
        </Button>
      </Tip>
      <PromptCompareDialog
        open={comparing && edited}
        onOpenChange={setComparing}
        name={name}
        defaultText={defaultValue}
        text={value}
        vocabulary={vocabulary}
        surface={surface}
      />
    </div>
  );
}
