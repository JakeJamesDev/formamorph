import type { ReactNode } from 'react';
import { HintInfo } from '@/components/SettingsRows';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';

/** A label with its hint behind an ⓘ, for the Mascot tab's narrow preview widget. */
export function WidgetLabel({ htmlFor, copy }: { htmlFor?: string; copy: { label: string; hint: string } }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {htmlFor ? <label htmlFor={htmlFor} className="min-w-0 text-label hyphens-auto break-words">{copy.label}</label> : <span className="min-w-0 text-label hyphens-auto break-words">{copy.label}</span>}
      <HintInfo field={copy.label}>{copy.hint}</HintInfo>
    </span>
  );
}

/** The grid that lines up its {@link WidgetRow}s: a label column as wide as the longest label, up to half the widget. */
export const WIDGET_ROWS = 'grid grid-cols-[fit-content(50%)_minmax(0,1fr)]';

/** One line of the preview widget: the label in the column {@link WIDGET_ROWS} sets, the control beside it. */
export function WidgetRow({ id, copy, target, children }: {
  id: string;
  copy: { label: string; hint: string };
  /** Marks the row as a Take Me There target. */
  target?: TargetAttribute;
  children: ReactNode;
}) {
  return (
    <div className="col-span-2 grid grid-cols-subgrid items-center" {...target}>
      <WidgetLabel htmlFor={id} copy={copy} />
      {children}
    </div>
  );
}
