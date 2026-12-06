import { i18n } from '@/i18n/instance';

/** A pause in seconds as the slider reads it: `30 s`, `1 min`, `1 min 30 s`. */
export function formatPause(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return i18n.t(($) => $.game.formatPause.seconds, { seconds: rest });
  return rest === 0
    ? i18n.t(($) => $.game.formatPause.minutes, { minutes })
    : i18n.t(($) => $.game.formatPause.minutesSeconds, { minutes, seconds: rest });
}
