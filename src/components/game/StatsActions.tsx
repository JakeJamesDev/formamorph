import { useTranslation } from 'react-i18next';
import { Pencil, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import { withEndpointLine } from '@/lib/endpointTip';
import { cn } from '@/lib/utils';

/** The Stats panel's Edit Stats and Regenerate Stats pair, bound to the viewed turn. */
export function StatsActions({ past, busy, editing, onEditingChange, onRegenerate, endpointLine = '', className }: {
  /** The viewed turn is a past one. */
  past: boolean;
  /** A reply or scene render runs, or no turn exists yet. */
  busy: boolean;
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  /** Absent when stat updates are off or the world has no stats, which hides Regenerate Stats. */
  onRegenerate?: () => void;
  /** The stat pass's "Sends to …" line under the Regenerate Stats tip. */
  endpointLine?: string;
  className?: string;
}) {
  const { t } = useTranslation('play');
  return (
    <div className={cn('flex items-center gap-0.5', className)}>
      <Tip tip={t(($) => $.play.statsActions.edit)}>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onEditingChange(!editing)}
          disabled={past}
          aria-label={t(($) => $.play.statsActions.edit)}
          aria-pressed={editing}
          className="h-8 w-8 border-transparent"
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </Tip>
      {onRegenerate && (
        <Tip tip={withEndpointLine(t(($) => $.play.statsActions.regenerate), endpointLine)} labelsChild={false}>
          <Button
            variant="ghost"
            size="icon"
            onClick={onRegenerate}
            disabled={past || busy}
            aria-label={t(($) => $.play.statsActions.regenerate)}
            className="h-8 w-8 border-transparent"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        </Tip>
      )}
    </div>
  );
}
