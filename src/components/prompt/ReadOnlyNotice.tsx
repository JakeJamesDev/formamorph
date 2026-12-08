import { useTranslation } from 'react-i18next';
import { Lock, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { SM_BREAKPOINT, useIsMobile } from '@/lib/useIsMobile';

/**
 * Why a preset's controls won't take input, and the way out. A locked surface looks broken rather than
 * protected — the caret does nothing, a dropdown won't open — so it says what is read-only and offers to
 * duplicate it. Shared by the prompt editor and the per-prompt Options panel so both read identically.
 */
export function ReadOnlyNotice({ reason, onRequestEdit, className }: {
  /** What is read-only, named for the reader (e.g. a built-in preset's name). The tip and screen readers get it. */
  reason: string;
  /** Duplicate the preset and edit the copy. Omitted where there is nothing to offer. */
  onRequestEdit?: () => void;
  className?: string;
}) {
  const { t } = useTranslation('game');
  // Below `sm` the button keeps its icon only, so the label and the button share one line in every language.
  const iconOnly = useIsMobile(SM_BREAKPOINT);
  const editLabel = t(($) => $.game.promptEditor.readOnly.duplicateAndEdit);
  return (
    <div
      className={cn(
        // Stays at meta on mobile, so the label and the button share one line.
        'flex flex-shrink-0 items-center gap-2 rounded-md border border-border bg-muted/50 px-2 py-1 text-meta sm:text-helper text-muted-foreground',
        className,
      )}
    >
      <Lock className="h-3.5 w-3.5 shrink-0" />
      {/* One line, never wrapped, so the bar shows a short label and the tip carries the full sentence. The tip
          rides the text rather than the row: the row holds a button, and a tab stop wrapped around one reads as a
          control that does nothing. */}
      <Tip tip={reason} labelsChild={false}>
        <span className="min-w-0 flex-1 truncate">{t(($) => $.game.promptEditor.readOnly.label)}</span>
      </Tip>
      <span className="sr-only">{reason}</span>
      {onRequestEdit && (iconOnly ? (
        <Tip tip={editLabel}>
          <Button variant="outline" size="sm" className="h-7 w-7 shrink-0 px-0" onClick={onRequestEdit}>
            <Copy className="h-3.5 w-3.5" aria-hidden />
          </Button>
        </Tip>
      ) : (
        <Button variant="outline" size="sm" className="h-7 shrink-0 px-2" onClick={onRequestEdit}>
          <Copy className="mr-1 h-3.5 w-3.5" /> {editLabel}
        </Button>
      ))}
    </div>
  );
}
