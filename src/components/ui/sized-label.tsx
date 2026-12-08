import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const SIZER = 'invisible [grid-area:1/1] before:content-[attr(data-label)]';

/**
 * Shows `children` in a box as wide as the widest of `labels`, so a control whose text changes with its state
 * keeps one size. The sizers are drawn by CSS, so they stay out of the element's text.
 */
export function SizedLabel({ labels, children, className }: { labels: readonly string[]; children: ReactNode; className?: string }) {
  return (
    <span className={cn('grid whitespace-nowrap', className)}>
      <span className="[grid-area:1/1]">{children}</span>
      {labels.map((label, index) => <span key={index} aria-hidden className={SIZER} data-label={label} />)}
    </span>
  );
}
