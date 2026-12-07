import { seasonFor } from './seasonSchedule';

/** The countdown's length: the sign counts and the ball comes down through these last seconds of the year. */
export const COUNTDOWN_SECONDS = 60;
/** The countdown's tick, in milliseconds; the ball's move between ticks is a transition of the same length. */
export const COUNTDOWN_TICK_MS = 250;

export interface Countdown {
  /** The sign's text: the old year, the seconds that remain as two numerals, or the new year. */
  text: string;
  /** How far the ball has come down, 0 at rest at the top to 1 on the sign. */
  drop: number;
  /** The midnight show must start. */
  show: boolean;
}

/** Seconds from `now` to the midnight that ends December 31, or null on any other day. */
export function secondsToMidnight(now: Date): number | null {
  const active = seasonFor(now);
  if (active?.season !== 'newYear' || !active.eve) return null;
  return (new Date(active.year, 0, 1).getTime() - now.getTime()) / 1000;
}

/** The still scene at `now`: no seconds, the old year with the ball at rest, then the new year with it on the sign. */
export function stillCountdown(now: Date): Countdown {
  return { text: String(now.getFullYear()), drop: secondsToMidnight(now) === null ? 1 : 0, show: false };
}

/** What the New Year scene shows at local time `now`, given the year whose show this device last played. */
export function countdown(now: Date, lastShowYear: number | null): Countdown {
  const year = now.getFullYear();
  const left = secondsToMidnight(now);
  if (left === null) {
    const active = seasonFor(now);
    return { text: String(year), drop: 1, show: active?.season === 'newYear' && lastShowYear !== year };
  }
  if (left > COUNTDOWN_SECONDS) return { text: String(year), drop: 0, show: false };
  return { text: String(Math.ceil(left)).padStart(2, '0'), drop: 1 - left / COUNTDOWN_SECONDS, show: false };
}
