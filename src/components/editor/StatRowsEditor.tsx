import { useTranslation } from 'react-i18next';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fieldFrame } from '@/lib/historyField';
import type { StatRow, StatRowSide } from '@/lib/traitTree';
import type { Stat } from '@/types';

/** The picker value of a global stat on an owner's trait, kept apart from an own stat with the same id. */
// eslint-disable-next-line no-restricted-syntax -- Select value prefix, not text
const GLOBAL_ITEM = 'global:';

/** A stat row's picker value: its Global item when it moves a global stat on an owner. */
const pickerValue = (row: StatRow, side: StatRowSide) => (side === 'global' ? GLOBAL_ITEM + row.statId : row.statId);

/** `row` pointed at the stat a picker value names; a Global item takes the global target. */
function pickedRow<R extends StatRow>(row: R, value: string): R {
  const rest = { ...row };
  delete rest.target;
  return value.startsWith(GLOBAL_ITEM)
    ? { ...rest, statId: value.slice(GLOBAL_ITEM.length), target: 'global' }
    : { ...rest, statId: value };
}

/** One labeled list of stats a stat row can name. */
export interface StatChoices {
  label?: string;
  stats: readonly Stat[];
  /** The global stats on an owner's trait, whose items take the global target. */
  global?: boolean;
}

/** The stat options of a stat row, under a heading per list when there is more than one. */
function StatOptions({ choices, label }: { choices: readonly StatChoices[]; label: (name: string) => string }) {
  const items = (choice: StatChoices) => choice.stats.map((stat) => {
    const value = choice.global ? GLOBAL_ITEM + stat.id : stat.id;
    return <SelectItem key={value} value={value}>{label(stat.name)}</SelectItem>;
  });
  if (choices.length === 1) return <>{items(choices[0])}</>;
  return (
    <>
      {choices.map((choice) => (
        <SelectGroup key={choice.label}>
          <SelectLabel>{choice.label}</SelectLabel>
          {items(choice)}
        </SelectGroup>
      ))}
    </>
  );
}

/** A stat row's stat Select over `choices`: on an owner's trait, a Global item points the row at the global stat. */
export function StatRowSelect<R extends StatRow>({ row, onPick, choices, label, side, disabled, frame, ariaLabel }: {
  row: R;
  onPick: (next: R) => void;
  choices: readonly StatChoices[];
  label: (name: string) => string;
  side: StatRowSide;
  disabled?: boolean;
  frame: ReturnType<typeof fieldFrame>;
  ariaLabel?: string;
}) {
  const { t } = useTranslation('editor');
  return (
    <Select value={pickerValue(row, side)} onValueChange={(value) => onPick(pickedRow(row, value))} disabled={disabled}>
      <SelectTrigger {...frame} {...(ariaLabel ? { 'aria-label': ariaLabel } : {})}>
        <SelectValue placeholder={t(($) => $.editor.statRowsEditor.selectStat)} />
      </SelectTrigger>
      <SelectContent>
        <StatOptions choices={choices} label={label} />
      </SelectContent>
    </Select>
  );
}
