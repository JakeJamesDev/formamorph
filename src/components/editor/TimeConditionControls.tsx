import { useTranslation } from 'react-i18next';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { DAYPARTS, daypartSet, isDaypart } from '@/lib/gameClock';
import { DAYPART_LABELS as LABELS } from '@/lib/routineTime';
import { notFlag } from '@/lib/requirementRows';
import type { Daypart, TimeRequirement } from '@/types';

/**
 * The daypart multi-select a time Condition chip carries, in clock order. Every daypart can be off; an empty
 * Condition reads as unresolved. `accepts` says whether a replacement would repeat another Condition in the row.
 */
export function TimeConditionControls({ requirement, accepts, onChange }: {
  requirement: TimeRequirement;
  accepts: (next: TimeRequirement) => boolean;
  onChange: (next: TimeRequirement) => void;
}) {
  const { t } = useTranslation('editor');
  const on = daypartSet(requirement.dayparts);
  const toggled = (part: Daypart): TimeRequirement =>
    ({ kind: 'time', dayparts: daypartSet(on.includes(part) ? on.filter((d) => d !== part) : [...on, part]), ...notFlag(requirement.not) });
  return (
    <ToggleGroup
      type="multiple"
      aria-label={t(($) => $.editor.timeConditionControls.label)}
      value={on}
      onValueChange={(v) => {
        onChange({ kind: 'time', dayparts: daypartSet(v.filter(isDaypart)), ...notFlag(requirement.not) });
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
