import { formatDate } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';

/**
 * The reset instant as a local weekday and time in the format locale, such as "Monday at 5:00 PM". `timeZone` defaults to the
 * viewer's zone; null for a missing or unreadable instant.
 */
export function formatResetTime(resetAt: string | null, timeZone?: string): string | null {
  if (!resetAt) return null;
  const date = new Date(resetAt);
  if (Number.isNaN(date.getTime())) return null;
  const day = formatDate(date, { weekday: 'long', timeZone });
  // NFKC folds the narrow no-break space that newer ICU puts before AM/PM into a plain space.
  const time = formatDate(date, { hour: 'numeric', minute: '2-digit', timeZone }).normalize('NFKC');
  return i18n.t(($) => $.shared.resetTime.dayAtTime, { day, time });
}
