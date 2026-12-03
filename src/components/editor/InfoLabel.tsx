import type { ComponentProps } from 'react';
import { HintInfo } from '@/components/SettingsRows';
import { Label } from '@/components/ui/label';

/** A field's label with its ⓘ beside it, named for the field. `info` is the ⓘ's Markdown body. */
export function InfoLabel({ field, info, ...label }: Omit<ComponentProps<typeof Label>, 'children'> & { field: string; info: string }) {
  return (
    <div className="flex items-center gap-2">
      <Label {...label}>{field}</Label>
      <HintInfo field={field}>{info}</HintInfo>
    </div>
  );
}
