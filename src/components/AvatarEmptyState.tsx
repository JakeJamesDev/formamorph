import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Hint } from '@/components/ui/typography';
import { cn } from '@/lib/utils';

/** A surface with no Avatar in the library: why it is empty, and the action that adds a .vrm file. */
export function AvatarEmptyState({ onAdd, disabled, className }: { onAdd: () => void; disabled?: boolean; className?: string }) {
  const { t } = useTranslation('game');
  return (
    <div className={cn('flex flex-col items-center gap-3 px-4 text-center select-none', className)}>
      <Hint className="max-w-md">{t(($) => $.game.avatarEmptyState.hint)}</Hint>
      <Button variant="outline" size="sm" onClick={onAdd} disabled={disabled}>{t(($) => $.game.avatarEmptyState.import)}</Button>
    </div>
  );
}
