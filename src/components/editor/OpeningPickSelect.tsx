import { useTranslation } from 'react-i18next';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { OpeningIcon } from '@/lib/elementIcons';
import { pickedOption } from '@/lib/testBench/openingPick';
import type { OpeningPickHandle } from '@/lib/testBench/useOpeningPick';
import { cn } from '@/lib/utils';

// Radix has no value for "nothing selected", so None carries a token of its own.
// eslint-disable-next-line no-restricted-syntax -- Radix sentinel value, never shown
const NONE = '__none__';

/** The Opening a Test Code box or the Test Bench runs as: None, then every Opening grouped by owner. */
export function OpeningPickSelect({ pick, groups, setPick, label, id, className }: OpeningPickHandle & { label?: string; id?: string; className?: string }) {
  const { t } = useTranslation('editor');
  const options = groups.flatMap((group) => group.options);
  return (
    <Select
      value={pickedOption(groups, pick)?.id ?? NONE}
      onValueChange={(id) => setPick(options.find((option) => option.id === id)?.key ?? null)}
      disabled={options.length === 0}
    >
      <SelectTrigger id={id} size="sm" aria-label={label ?? t(($) => $.editor.openingPickSelect.opening)}className={cn('min-w-0 gap-1', className)}>
        <OpeningIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{t(($) => $.editor.openingPickSelect.none)}</SelectItem>
        {groups.map((group, at) => (
          <SelectGroup key={`${at}:${group.label}`}>
            <SelectLabel>{group.label}</SelectLabel>
            {group.options.map((option) => <SelectItem key={option.id} value={option.id}>{option.label}</SelectItem>)}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
