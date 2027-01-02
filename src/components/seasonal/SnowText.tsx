import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { CapDepth } from './SeasonCap';
import { clipTo, snowSplit, type SnowSplit } from './snowSplit';
import { useWindowSize } from './useWindowSize';

/**
 * Text that lies on the main menu's page. Where a snow drift is behind it, it takes a dark color, cut
 * along the drift's edge. The rest is stronger in the season, to read over the trees. A `group`
 * ancestor's hover makes both parts solid.
 */
export function SnowText({ children }: { children: ReactNode }) {
  const depth = useContext(CapDepth);
  const view = useWindowSize();
  const ref = useRef<HTMLSpanElement>(null);
  const [split, setSplit] = useState<SnowSplit | null>(null);
  // Every render, since a button that appears beside the text moves it without resizing it.
  useLayoutEffect(() => {
    const next = ref.current && depth > 0 ? snowSplit(ref.current.getBoundingClientRect(), view, depth) : null;
    setSplit((held) => (held && next && clipTo(held.snow).clipPath === clipTo(next.snow).clipPath ? held : next));
  });
  return (
    <span ref={ref} className="relative inline-block">
      <span
        data-season-on-page=""
        className={cn('block', depth > 0 && 'text-foreground/70 group-hover:text-foreground transition-colors [&_.text-info]:text-[color:var(--season-info)]')}
        style={split ? clipTo(split.page) : undefined}
      >
        {children}
      </span>
      {split && (
        <span
          aria-hidden
          data-season-on-snow=""
          className="absolute inset-0 text-[color:var(--season-on-snow)] opacity-70 group-hover:opacity-100 transition-opacity [&_*]:text-inherit"
          style={clipTo(split.snow)}
        >
          {children}
        </span>
      )}
    </span>
  );
}
