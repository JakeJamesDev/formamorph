import { useTranslation } from 'react-i18next';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { WEATHER_LABELS, isWeatherKind, weatherKindSet } from '@/lib/weather';
import { notFlag } from '@/lib/requirements';
import type { WeatherKind, WeatherCondition } from '@/types';

/**
 * The kind multi-select a weather Condition chip carries, over the kinds the world allows. Every kind can be off;
 * an empty Condition reads as unresolved. `accepts` says whether a replacement would repeat another Condition in the Requirement.
 */
export function WeatherConditionControls({ condition, kinds, accepts, onChange }: {
  condition: WeatherCondition;
  kinds: readonly WeatherKind[];
  accepts: (next: WeatherCondition) => boolean;
  onChange: (next: WeatherCondition) => void;
}) {
  const { t } = useTranslation('editor');
  const on = weatherKindSet(condition.kinds);
  const toggled = (kind: WeatherKind): WeatherCondition =>
    ({ kind: 'weather', kinds: weatherKindSet(on.includes(kind) ? on.filter((k) => k !== kind) : [...on, kind]), ...notFlag(condition.not) });
  return (
    <ToggleGroup
      type="multiple"
      aria-label={t(($) => $.editor.weatherConditionControls.label)}
      value={on}
      onValueChange={(v) => {
        onChange({ kind: 'weather', kinds: weatherKindSet(v.filter(isWeatherKind)), ...notFlag(condition.not) });
      }}
      className="h-auto min-w-0 flex-wrap gap-y-0.5"
    >
      {kinds.map((kind) => {
        const next = toggled(kind);
        return (
          <ToggleGroupItem key={kind} value={kind} disabled={!accepts(next)} className="h-6 px-2 text-helper">
            {WEATHER_LABELS[kind]}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
