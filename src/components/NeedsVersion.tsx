import { Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ContentKind } from '@/lib/contentFormat';
import { needsVersionText, offerContentUpdate, requiredSourceText } from '@/lib/needsVersion';

/**
 * The needs-version state of content this app cannot read: what it needs, and Update. Clicks stop here, so
 * a tile that holds it never opens or selects.
 *
 * @param compact - The lock and Update alone, with the line for screen readers, for a tile too small for it
 * @param inline - The line and Update side by side, for a list row
 */
export function NeedsVersion({ kind, format, minVersion, subject, unnamedSource, compact, inline, className }: {
  kind: ContentKind;
  format: number;
  /** The server's first release for a listing's format, which this app's own table cannot know. */
  minVersion?: string;
  /** Names what needs it, when that is not the thing the state sits on. */
  subject?: string;
  /** A required source with no name needs it. */
  unnamedSource?: boolean;
  compact?: boolean;
  inline?: boolean;
  className?: string;
}) {
  const { t } = useTranslation('shared');
  const text = needsVersionText(kind, format, minVersion);
  return (
    <div
      className={cn('flex items-center justify-center', inline ? 'flex-row gap-3' : 'flex-col gap-2 p-2 text-center', className)}
      onClick={(event) => event.stopPropagation()}
    >
      <p className="flex items-center gap-1.5 text-label text-muted-foreground">
        <Lock className="h-4 w-4 shrink-0" aria-hidden />
        <span className={cn('min-w-0', compact && 'sr-only')}>
          {subject
            ? t(($) => $.shared.needsVersion.withSubject, { subject, text })
            : unnamedSource ? requiredSourceText(kind, format, minVersion) : text}
        </span>
      </p>
      <Button size="sm" variant="outline" onClick={() => offerContentUpdate(kind, format, minVersion)}>{t(($) => $.shared.buttons.update)}</Button>
    </div>
  );
}
