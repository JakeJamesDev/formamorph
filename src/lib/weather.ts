import type { AllowedWeatherKind, GameLocation, Opening, WeatherKind, WorldOverview, WorldWeather } from '@/types';
import { daypartAt, type WorldCalendar } from '@/lib/gameClock';
import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';

/** True after `elapsed` story hours in any daypart but night: when Bright Sun can show. */
export const isDaylight = (elapsed: number, calendar?: WorldCalendar): boolean => daypartAt(elapsed, calendar) !== 'night';

/** Every kind but Clear, in list order. */
/* eslint-disable no-restricted-syntax -- weather kind ids */
export const ALLOWED_KINDS = [
  'brightSun', 'rain', 'storm', 'snow', 'blizzard', 'hail', 'fog', 'fallingLeaves', 'sandstorm', 'ashfall',
] as const satisfies readonly AllowedWeatherKind[];
/* eslint-enable no-restricted-syntax */

/** Each kind's name on screen, in the UI Language. */
export const WEATHER_LABELS: Readonly<Record<WeatherKind, string>> = {
  get clear() { return i18n.t(($) => $.game.weather.kinds.clear); },
  get rain() { return i18n.t(($) => $.game.weather.kinds.rain); },
  get snow() { return i18n.t(($) => $.game.weather.kinds.snow); },
  get storm() { return i18n.t(($) => $.game.weather.kinds.storm); },
  get blizzard() { return i18n.t(($) => $.game.weather.kinds.blizzard); },
  get hail() { return i18n.t(($) => $.game.weather.kinds.hail); },
  get fog() { return i18n.t(($) => $.game.weather.kinds.fog); },
  get sandstorm() { return i18n.t(($) => $.game.weather.kinds.sandstorm); },
  get ashfall() { return i18n.t(($) => $.game.weather.kinds.ashfall); },
  get fallingLeaves() { return i18n.t(($) => $.game.weather.kinds.fallingLeaves); },
  get brightSun() { return i18n.t(($) => $.game.weather.kinds.brightSun); },
};

/** Each kind's name in the Condition clauses, which a script and the help AI also read (Q7). */
export const FIXED_WEATHER_NAMES: Readonly<Record<WeatherKind, string>> = {
  clear: fixedEnglish('Clear'), rain: fixedEnglish('Rain'), snow: fixedEnglish('Snow'), storm: fixedEnglish('Storm'),
  blizzard: fixedEnglish('Blizzard'), hail: fixedEnglish('Hail'), fog: fixedEnglish('Fog'), sandstorm: fixedEnglish('Sandstorm'),
  ashfall: fixedEnglish('Ashfall'), fallingLeaves: fixedEnglish('Falling Leaves'), brightSun: fixedEnglish('Bright Sun'),
};

export const isWeatherKind = (value: unknown): value is WeatherKind =>
  value === 'clear' || (ALLOWED_KINDS as readonly unknown[]).includes(value);

/** Every kind, Clear first. */
// eslint-disable-next-line no-restricted-syntax -- a weather kind id
export const ALL_WEATHER_KINDS: readonly WeatherKind[] = ['clear', ...ALLOWED_KINDS];

/** `kinds` once each, in list order. */
export const weatherKindSet = (kinds: readonly WeatherKind[]): WeatherKind[] => ALL_WEATHER_KINDS.filter((kind) => kinds.includes(kind));

/** Weather kinds in words, in list order, for the Condition clauses: "Rain or Storm". */
export const weatherKindsText = (kinds: readonly WeatherKind[], locale?: string, names: Readonly<Record<WeatherKind, string>> = FIXED_WEATHER_NAMES): string =>
  formatList(weatherKindSet(kinds).map((kind) => names[kind]), 'disjunction', locale);

/** The kinds the world allows, in list order. Empty or absent = Clear alone. */
export const allowedWeatherKinds = (weather: WorldWeather | null | undefined): WeatherKind[] => {
  const kinds = weatherKindSet(weather?.allowed ?? []);
  return kinds.length ? kinds : ['clear'];
};

/** The world's one kind when it allows only one, else null: that kind is the weather all story long. */
export const fixedWeather = (weather: WorldWeather | null | undefined): WeatherKind | null => {
  const kinds = allowedWeatherKinds(weather);
  return kinds.length === 1 ? kinds[0] : null;
};

/** True when the world allows two or more kinds, so the story can change the weather. */
export const weatherChanges = (weather: WorldWeather | null | undefined): boolean => fixedWeather(weather) === null;

/** True unless the world allows Clear alone: the narrator, the Sheltered flag and the weather view have something to read. */
export const hasWeather = (weather: WorldWeather | null | undefined): boolean => fixedWeather(weather) !== 'clear';

/** The weather a story holds before anything sets it: Clear when allowed, else the first allowed kind. */
export const fallbackWeather = (weather: WorldWeather | null | undefined): WeatherKind => {
  const kinds = allowedWeatherKinds(weather);
  return kinds.includes('clear') ? 'clear' : kinds[0];
};

/** What a gate input outside play reads of the world's Weather: the start weather a weather Condition holds on, and the
 *  kinds the editor offers. The kinds are absent while the weather cannot change. */
export const weatherGate = (weather: WorldWeather | null | undefined): { weather?: WeatherKind; weatherKinds?: WeatherKind[] } => {
  const start = fixedWeather(weather) ?? weather?.defaultWeather;
  return { ...(start && { weather: start }), ...(weatherChanges(weather) && { weatherKinds: allowedWeatherKinds(weather) }) };
};

/** The kinds an Opening's Weather can pick, or undefined while the world's weather cannot change (the picker hides). */
export const weatherKindsOf = (overview: Pick<WorldOverview, 'weather'> | null | undefined): WeatherKind[] | undefined =>
  (weatherChanges(overview?.weather) ? allowedWeatherKinds(overview?.weather) : undefined);

/** What the player feels: the World Weather, or null in a Sheltered location. */
export const experiencedWeather = (
  worldWeather: WeatherKind | undefined,
  location: Pick<GameLocation, 'sheltered'> | null | undefined,
): WeatherKind | null => (location?.sheltered ? null : worldWeather ?? 'clear');

/** The narrator's weather sentences: prompt text (Q7). */
const WEATHER_SENTENCES: Record<WeatherKind, string> = {
  clear: fixedEnglish('The sky is clear.'),
  rain: fixedEnglish('It is raining.'),
  snow: fixedEnglish('It is snowing.'),
  storm: fixedEnglish('A storm is raging.'),
  blizzard: fixedEnglish('A blizzard is blowing.'),
  hail: fixedEnglish('It is hailing.'),
  fog: fixedEnglish('A thick fog hangs in the air.'),
  sandstorm: fixedEnglish('A sandstorm is blowing.'),
  ashfall: fixedEnglish('Ash is falling from the sky.'),
  fallingLeaves: fixedEnglish('Leaves are falling on the breeze.'),
  brightSun: fixedEnglish('The sun is bright overhead.'),
};

/** The narrator's weather line: the World Weather, and a Sheltered note while there is weather to shelter from. */
export const weatherLine = (weather: WeatherKind, sheltered: boolean): string =>
  (sheltered && weather !== 'clear' ? `${WEATHER_SENTENCES[weather]} ${fixedEnglish('You are under shelter from it.')}` : WEATHER_SENTENCES[weather]);

/** The clock tip's weather: the kind's name, and a Sheltered note while there is weather to shelter from. */
export const clockWeatherText = (weather: WeatherKind, sheltered: boolean): string =>
  (sheltered && weather !== 'clear' ? i18n.t(($) => $.game.weather.sheltered, { weather: WEATHER_LABELS[weather] }) : WEATHER_LABELS[weather]);

/** The kinds the Weather Pass may answer with: the allowed kinds, without Bright Sun outside daylight. */
export const offeredWeatherKinds = (weather: WorldWeather | null | undefined, daylight: boolean): WeatherKind[] =>
  allowedWeatherKinds(weather).filter((kind) => daylight || kind !== 'brightSun');

/** The nightfall rule: Bright Sun turns into Clear when the turn ends outside daylight. */
export const afterNightfall = (weather: WeatherKind, endsInDaylight: boolean): WeatherKind =>
  (weather === 'brightSun' && !endsInDaylight ? 'clear' : weather);

/** A change in what the player experiences. `foreground` says whether it may play the full-screen effect. */
export interface WeatherChange {
  from: WeatherKind | null;
  to: WeatherKind | null;
  foreground: boolean;
}

/** The Weather Change between two experienced weathers, or null when nothing changed. A change into Clear or
 *  Shelter, on the opening turn, or by the nightfall rule never fires foreground. */
export function weatherChangeOf({ before, after, isOpeningTurn, nightfall = false }: {
  before: WeatherKind | null;
  after: WeatherKind | null;
  isOpeningTurn: boolean;
  nightfall?: boolean;
}): WeatherChange | null {
  if (before === after) return null;
  return { from: before, to: after, foreground: after !== null && after !== 'clear' && !isOpeningTurn && !nightfall };
}

/** The Weather Change a landed turn reports: from what the player felt where the turn's last reported move left
 *  them, to the turn's World Weather where it ends. */
export function landedWeatherChange({ before, after, from, to, isOpeningTurn, nightfall }: {
  before: WeatherKind;
  after: WeatherKind;
  from: Pick<GameLocation, 'sheltered'> | null | undefined;
  to: Pick<GameLocation, 'sheltered'> | null | undefined;
  isOpeningTurn: boolean;
  nightfall: boolean;
}): WeatherChange | null {
  return weatherChangeOf({ before: experiencedWeather(before, from), after: experiencedWeather(after, to), isOpeningTurn, nightfall });
}

/** What a New Game or a redraw starts with, resolved from the drawn Opening and the world. `weather` is null when
 *  nothing is authored, so the page-one read can decide. */
export interface ResolvedStart {
  startHour: number | null;
  weather: WeatherKind | null;
}

/** The save's weather field for a resolved weather: Clear and unset are both stored as absent. */
export const savedWeather = (weather: WeatherKind | null | undefined): AllowedWeatherKind | undefined =>
  weather && weather !== 'clear' ? weather : undefined;

/** The authored start weather: the world's one kind when it allows one, else the Opening's, else the world's Default
 *  Weather, else null. A kind the world no longer allows reads as unset at its level (the Test Bench flags it). */
export function authoredStartWeather(opening: Opening | null | undefined, overview: WorldOverview | null | undefined): WeatherKind | null {
  const weather = overview?.weather;
  const fixed = fixedWeather(weather);
  if (fixed) return fixed;
  if (!weather) return null;
  const allowed = allowedWeatherKinds(weather);
  const fits = (kind: WeatherKind | undefined): kind is WeatherKind => !!kind && allowed.includes(kind);
  if (fits(opening?.weather)) return opening.weather;
  return fits(weather.defaultWeather) ? weather.defaultWeather : null;
}
