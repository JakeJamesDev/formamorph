import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A delete control at the end of a row: no outline or fill, a muted icon that turns destructive on hover. */
export const QuietTrashButton = forwardRef<HTMLButtonElement, Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> & { label: string }>(
  ({ label, className, type = 'button', ...props }, ref) => (
    <button
      ref={ref} type={type} aria-label={label}
      className={cn(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:text-destructive focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <Trash2 className="h-4 w-4" aria-hidden />
    </button>
  ),
);
QuietTrashButton.displayName = 'QuietTrashButton';
