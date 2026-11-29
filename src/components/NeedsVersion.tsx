import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ContentKind } from '@/lib/contentFormat';
import { needsVersionText, offerContentUpdate } from '@/lib/needsVersion';

/**
 * The needs-version state of content this app cannot read: what it needs, and Update. Clicks stop here, so
 * a tile that holds it never opens or selects.
 *
 * @param compact - The lock and Update alone, with the line for screen readers, for a tile too small for it
 * @param inline - The line and Update side by side, for a list row
 */
export function NeedsVersion({ kind, format, compact, inline, className }: {
  kind: ContentKind;
  format: number;
  compact?: boolean;
  inline?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn('flex items-center justify-center', inline ? 'flex-row gap-3' : 'flex-col gap-2 p-2 text-center', className)}
      onClick={(event) => event.stopPropagation()}
    >
      <p className="flex items-center gap-1.5 text-label text-muted-foreground">
        <Lock className="h-4 w-4 shrink-0" aria-hidden />
        <span className={cn(compact && 'sr-only')}>{needsVersionText(kind, format)}</span>
      </p>
      <Button size="sm" variant="outline" onClick={() => offerContentUpdate(kind, format)}>Update</Button>
    </div>
  );
}
