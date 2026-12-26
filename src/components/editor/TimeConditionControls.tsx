import { useTranslation } from 'react-i18next';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { DAYPARTS, daypartSet, isDaypart } from '@/lib/gameClock';
import { DAYPART_LABELS as LABELS } from '@/lib/routineTime';
import { notFlag } from '@/lib/requirements';
import type { Daypart, TimeCondition } from '@/types';

/**
 * The daypart multi-select a time Condition chip carries, in clock order. Every daypart can be off; an empty
 * Condition reads as unresolved. `accepts` says whether a replacement would repeat another Condition in the Requirement.
 */
export function TimeConditionControls({ condition, accepts, onChange }: {
  condition: TimeCondition;
  accepts: (next: TimeCondition) => boolean;
  onChange: (next: TimeCondition) => void;
}) {
  const { t } = useTranslation('editor');
  const on = daypartSet(condition.dayparts);
  const toggled = (part: Daypart): TimeCondition =>
    ({ kind: 'time', dayparts: daypartSet(on.includes(part) ? on.filter((d) => d !== part) : [...on, part]), ...notFlag(condition.not) });
  return (
    <ToggleGroup
      type="multiple"
      aria-label={t(($) => $.editor.timeConditionControls.label)}
      value={on}
      onValueChange={(v) => {
        onChange({ kind: 'time', dayparts: daypartSet(v.filter(isDaypart)), ...notFlag(condition.not) });
      }}
      className="h-auto min-w-0 flex-wrap gap-y-0.5"
    >
      {DAYPARTS.map((part) => {
        const next = toggled(part);
        return (
          <ToggleGroupItem
            key={part}
            value={part}
            disabled={!accepts(next)}
            className="h-6 px-2 text-helper"
          >
            {LABELS[part]}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
