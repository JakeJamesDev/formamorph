import React from 'react';
import { Popover, PopoverAnchor, PopoverArrow, PopoverContent } from '@/components/ui/popover';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';
import { cn } from '@/lib/utils';
import { sourceName } from './modifierText';
import type { ModifierCalloutView } from './types';

/** How long a callout stays before it fades. */
export const CALLOUT_MS = 4000;

/**
 * A short bubble over the touched row naming what just applied: "Healing Tonic +12 Health". It floats and
 * ignores the pointer, so it moves no row and blocks no click. A new `callout.key` shows it again.
 */
export function ModifierCallout({ callout, hold = false, children }: {
  callout: ModifierCalloutView | null;
  /** Keep it open: for a still frame. */
  hold?: boolean;
  /** The row it points at. */
  children: React.ReactNode;
}) {
  const reduce = usePrefersReducedMotion();
  const key = callout?.key ?? null;
  const [shown, setShown] = React.useState<string | null>(key);
  // Keyed on the key alone, so a caller that rebuilds the view each render never restarts the fade.
  React.useEffect(() => {
    setShown(key);
    if (key === null || hold) return;
    const timer = setTimeout(() => setShown(null), CALLOUT_MS);
    return () => clearTimeout(timer);
  }, [key, hold]);
  const name = callout ? sourceName(callout.source) : null;

  return (
    <Popover open={!!callout && shown === callout.key}>
      <PopoverAnchor asChild>
        <div>{children}</div>
      </PopoverAnchor>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={2}
        role="status"
        data-pass-through=""
        className={cn('pointer-events-none w-auto max-w-64 px-2.5 py-1 text-label shadow-sm', reduce && 'animate-none')}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {callout && (
          <span className="flex items-baseline gap-1.5">
            {name && <span className="min-w-0 truncate font-medium">{name}</span>}
            <span className="shrink-0 tabular-nums">{callout.change}</span>
          </span>
        )}
        <PopoverArrow />
      </PopoverContent>
    </Popover>
  );
}
