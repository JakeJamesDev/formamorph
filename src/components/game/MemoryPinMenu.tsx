import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pin, PinOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { Tip } from '@/components/ui/tooltip';
import { bubbleMenuButtonProps } from '@/lib/bubbleMenuOpen';
import type { MemoryPinMap } from '@/lib/milestoneMemory';

type PinChoice = MemoryPinMap[string];
type MenuValue = PinChoice | 'default';

/** The row's pin state as one icon: a filled pin, a crossed pin, or a faint pin for the default. */
function PinStateIcon({ pin }: { pin?: PinChoice }) {
  if (pin === 'keep') return <Pin className="h-3.5 w-3.5 fill-current text-primary" aria-hidden />;
  if (pin === 'drop') return <PinOff className="h-3.5 w-3.5 text-destructive" aria-hidden />;
  return <Pin className="h-3.5 w-3.5 opacity-40" aria-hidden />;
}

/**
 * A turn memory's pin control: one button that shows the pin state and opens Pin, Default and Forget.
 * Picking the checked option again changes nothing.
 */
export function MemoryPinMenu({ pin, onPin }: { pin?: PinChoice; onPin: (pin: PinChoice | null) => void }) {
  const { t } = useTranslation('game');
  const value: MenuValue = pin ?? 'default';
  const state = pin === 'keep'
    ? t(($) => $.game.memoryView.pinned)
    : pin === 'drop' ? t(($) => $.game.memoryView.forgotten) : t(($) => $.game.memoryView.pinChoice);
  const options: { value: MenuValue; label: string; icon: ReactNode }[] = [
    { value: 'keep', label: t(($) => $.game.memoryView.pin), icon: <Pin className="h-4 w-4" aria-hidden /> },
    { value: 'default', label: t(($) => $.game.memoryView.default), icon: <Pin className="h-4 w-4 opacity-40" aria-hidden /> },
    { value: 'drop', label: t(($) => $.game.memoryView.forget), icon: <PinOff className="h-4 w-4" aria-hidden /> },
  ];
  const choose = (next: string) => {
    if (next === value) return;
    onPin(next === 'keep' || next === 'drop' ? next : null);
  };
  return (
    <ContextMenu>
      <Tip tip={state}>
        <ContextMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={state}
            aria-haspopup="menu"
            className="h-6 w-6"
            {...bubbleMenuButtonProps('right')}
          >
            <PinStateIcon pin={pin} />
          </Button>
        </ContextMenuTrigger>
      </Tip>
      <ContextMenuContent collisionPadding={8}>
        <ContextMenuRadioGroup value={value} onValueChange={choose}>
          {options.map((option) => (
            <ContextMenuRadioItem key={option.value} value={option.value} checked={option.value === value}>
              {option.icon}
              {option.label}
            </ContextMenuRadioItem>
          ))}
        </ContextMenuRadioGroup>
      </ContextMenuContent>
    </ContextMenu>
  );
}
