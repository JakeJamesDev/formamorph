import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { PromptResetButton } from './PromptResetButton';

/** The footer Reset of a prompt's Options, right-aligned. The caller hides it on a built-in preset. */
export function PromptOptionsReset({ name, disabled, onReset, className }: {
  /** The prompt's name, such as "Narration". The confirm names it. */
  name: string;
  disabled: boolean;
  onReset: () => void;
  className?: string;
}) {
  const { t } = useTranslation('game');
  return (
    <div className={cn('flex items-center justify-end', className)}>
      <PromptResetButton
        label={t(($) => $.game.promptEditor.resetCompare.resetLabel)}
        title={t(($) => $.game.promptEditor.optionsReset.title, { name })}
        hint={t(($) => $.game.promptEditor.optionsReset.hint)}
        confirm={t(($) => $.game.promptEditor.optionsReset.confirm, { name })}
        disabled={disabled} onReset={onReset}
      />
    </div>
  );
}
