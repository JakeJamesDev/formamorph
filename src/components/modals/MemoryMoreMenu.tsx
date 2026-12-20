import { useTranslation } from 'react-i18next';
import { Loader2, MoreHorizontal, RefreshCw, Trash2, Undo2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { Tip } from '@/components/ui/tooltip';
import { Meta } from '@/components/ui/typography';
import { bubbleMenuButtonProps } from '@/lib/bubbleMenuOpen';
import { useEndpointTip } from '@/lib/useEndpointTip';

/** A memory's Regenerate request: whether this row's runs, and whether another one blocks it. */
export interface MemoryRegenerate {
  running: boolean;
  disabled: boolean;
  start: () => void;
  stop: () => void;
}

/** A memory row's More menu in Manage Memories: Regenerate, Revert and Delete. The button spins while this row regenerates. */
export function MemoryMoreMenu({ regenerate, revert, remove }: {
  regenerate?: MemoryRegenerate;
  revert?: () => void;
  remove: () => void;
}) {
  const { t } = useTranslation('game');
  const endpointTip = useEndpointTip();
  const more = t(($) => $.game.memoryManager.more);
  const sendsTo = regenerate ? endpointTip('summary') : '';
  const regenerateLabel = t(($) => $.game.memoryManager.regenerateMemory);
  return (
    <ContextMenu>
      <Tip tip={more}>
        <ContextMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={more} aria-haspopup="menu" className="h-6 w-6" {...bubbleMenuButtonProps('right')}>
            {regenerate?.running
              ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              : <MoreHorizontal className="h-3.5 w-3.5" aria-hidden />}
          </Button>
        </ContextMenuTrigger>
      </Tip>
      <ContextMenuContent className="w-56" collisionPadding={8}>
        {regenerate && (regenerate.running ? (
          <ContextMenuItem onSelect={regenerate.stop}>
            <X className="h-4 w-4 shrink-0" aria-hidden />
            {t(($) => $.game.memoryManager.stopRegenerating)}
          </ContextMenuItem>
        ) : (
          // Named by its label alone; where it sends is said, not part of its name.
          <ContextMenuItem
            disabled={regenerate.disabled}
            onSelect={regenerate.start}
            aria-label={sendsTo ? regenerateLabel : undefined}
            aria-description={sendsTo || undefined}
          >
            <RefreshCw className="h-4 w-4 shrink-0" aria-hidden />
            <span className="flex min-w-0 flex-col">
              {regenerateLabel}
              {sendsTo && <Meta className="truncate">{sendsTo}</Meta>}
            </span>
          </ContextMenuItem>
        ))}
        {revert && (
          <ContextMenuItem onSelect={revert}>
            <Undo2 className="h-4 w-4 shrink-0" aria-hidden />
            {t(($) => $.game.memoryManager.revertToOriginal)}
          </ContextMenuItem>
        )}
        {(regenerate || revert) && <ContextMenuSeparator />}
        <ContextMenuItem onSelect={remove} className="text-destructive focus:text-destructive">
          <Trash2 className="h-4 w-4 shrink-0" aria-hidden />
          {t(($) => $.game.memoryManager.deleteMemory)}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
