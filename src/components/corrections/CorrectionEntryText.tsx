import { cn } from '@/lib/utils';
import type { CorrectionEntry } from '@/types';
import { formsOf, useFormLabel } from '@/components/corrections/pluralForms';

/** A string's text, or each plural form on its own line with the form's label. */
export function CorrectionEntryText({ entry, className }: { entry: CorrectionEntry; className?: string }) {
  const formLabel = useFormLabel();
  if (entry.forms === undefined) return <span className={cn('break-words [overflow-wrap:anywhere]', className)}>{entry.text}</span>;

  return (
    <span className={cn('block space-y-0.5 break-words [overflow-wrap:anywhere]', className)}>
      {formsOf(entry).map((form) => (
        <span key={form} className="block">
          <span className="text-muted-foreground">{formLabel(form)}: </span>{entry.forms[form]}
        </span>
      ))}
    </span>
  );
}

/** A string's id, `namespace:key`, as the screens show and key it. */
export const stringId = (string: { namespace: string; key: string }): string => `${string.namespace}:${string.key}`;

/** An entry as one line, for a list row. */
export const entryLine = (entry: CorrectionEntry): string =>
  entry.forms === undefined ? entry.text : formsOf(entry).map((form) => entry.forms[form]).join(' · ');
