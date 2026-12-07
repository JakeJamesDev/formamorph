/** The day snow reaches full depth, and the day presents show. */
const CHRISTMAS_DAY = 25;

/** A season the main menu dresses for, with the values its scene reads from the date. */
export type ActiveSeason = {
  season: 'christmas';
  /** Snow depth, 0 to 1: even steps from December 1 to full on December 25. */
  depth: number;
  /** True on December 25. */
  presents: boolean;
} | {
  season: 'newYear';
  /** The year that starts at the midnight after December 31. */
  year: number;
  /** True on December 31. */
  eve: boolean;
};

/** The season active on `date` by its local calendar day, or null. The only place that knows dates. */
export function seasonFor(date: Date): ActiveSeason | null {
  const day = date.getDate();
  if (date.getMonth() === 0 && day === 1) return { season: 'newYear', year: date.getFullYear(), eve: false };
  if (date.getMonth() !== 11) return null;
  if (day === 31) return { season: 'newYear', year: date.getFullYear() + 1, eve: true };
  return { season: 'christmas', depth: Math.min(day, CHRISTMAS_DAY) / CHRISTMAS_DAY, presents: day === CHRISTMAS_DAY };
}

/** `YYYY-MM-DD` as local midnight of that day, or null for any other text or a day the month lacks. */
export function parseLocalDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}
