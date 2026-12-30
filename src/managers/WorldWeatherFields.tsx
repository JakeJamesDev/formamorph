import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { useAuthoredWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { HintInfo } from '@/components/SettingsRows';
import { MultiSelect } from '@/components/ui/multi-select';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { WeatherSelect } from '@/components/editor/WeatherSelect';
import { fieldFrame } from '@/lib/historyField';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { ALL_WEATHER_KINDS, allowedWeatherKinds, isWeatherKind, weatherChanges, weatherKindSet, WEATHER_LABELS } from '@/lib/weather';
import type { WorldWeather } from '@/types';

const kindOptions = () => ALL_WEATHER_KINDS.map((kind) => ({ value: kind, label: WEATHER_LABELS[kind] }));
/** The ⓘ behind Weather. */
// eslint-disable-next-line react-refresh/only-export-components -- text read at call time beside the component that shows it
export const weatherInfo = (): string => i18n.t(($) => $.editor.worldWeatherFields.weatherInfo);
/** The ⓘ behind Default Weather. */
// eslint-disable-next-line react-refresh/only-export-components -- text read at call time beside the component that shows it
export const defaultWeatherInfo = (): string => i18n.t(($) => $.editor.worldWeatherFields.defaultWeatherInfo);

// eslint-disable-next-line no-restricted-syntax -- a weather kind id, typed by WorldWeather
const CLEAR_ONLY: WorldWeather = { allowed: ['clear'] };

/** The world's Weather: the kinds it allows, and the weather a game starts in while it can change. */
export const WorldWeatherFields = () => {
  const { t } = useTranslation('editor');
  const worldOverview = useAuthoredWorld('worldOverview');
  const { updateWorldOverview } = useWorldActions();
  const stored = worldOverview.weather ?? CLEAR_ONLY;
  // A hand-edited world can lack the list.
  const picked = useMemo(() => weatherKindSet(stored.allowed ?? []), [stored.allowed]);
  const write = (patch: Partial<WorldWeather>) => updateWorldOverview({ weather: { ...stored, ...patch } });

  return (
    <div className="space-y-3" {...targetAttribute('worldEditor.overview', 'weather')}>
      <div className="space-y-1" {...fieldFrame('worldOverview', 'weatherAllowed')}>
        <InfoLabel id="world-weather-allowed-label" field={t(($) => $.editor.worldWeatherFields.weather)} info={weatherInfo()} />
        <MultiSelect
          aria-labelledby="world-weather-allowed-label"
          options={kindOptions()}
          defaultValue={picked}
          onValueChange={(kinds) => write({ allowed: weatherKindSet(kinds.filter(isWeatherKind)) })}
          placeholder={WEATHER_LABELS.clear}
          clearLabel={t(($) => $.editor.worldWeatherFields.deselectAll)}
        />
      </div>
      {weatherChanges(stored) && (
        <div className="space-y-1" {...fieldFrame('worldOverview', 'defaultWeather')}>
          <div className="flex items-center gap-2">
            <span className="text-label font-medium">{t(($) => $.editor.worldWeatherFields.defaultWeather)}</span>
            <HintInfo field={t(($) => $.editor.worldWeatherFields.defaultWeather)}>{defaultWeatherInfo()}</HintInfo>
            <WeatherSelect
              value={stored.defaultWeather}
              kinds={allowedWeatherKinds(stored)}
              onChange={(defaultWeather) => write({ defaultWeather: defaultWeather ?? undefined })}
              unsetLabel={t(($) => $.editor.worldWeatherFields.notSet)}
              ariaLabel={t(($) => $.editor.worldWeatherFields.defaultWeather)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
