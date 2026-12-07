// The rule lives beside the desktop shell, which loads no bundled module; this module keeps the page's API.
import { EVERY_DECIMAL, FIXED_FORMAT_LOCALE, formatLocaleOf, regionOf } from '../../electron/formatLocaleRule.cjs';
import { ENGLISH, i18n } from './instance';

export { FIXED_FORMAT_LOCALE, formatLocaleOf };

// Local, so the site bundle never reaches the game's desktop bridge types.
type DesktopBridge = { regionLocale?: string };

let regionForTests: string | null | undefined;

/** Pins the device region, so formatted text in a test never depends on the machine. `undefined` reads the device again. */
export function setDeviceRegionForTests(tag: string | null | undefined): void {
  regionForTests = tag;
}

/** The device region: the desktop shell's regional-format locale, else the device's first language tag. */
export function deviceRegion(): string | undefined {
  if (regionForTests !== undefined) return regionOf(regionForTests);
  const shell = typeof window === 'undefined' ? undefined : (window as { formamorphDesktop?: DesktopBridge }).formamorphDesktop;
  const first = typeof navigator === 'undefined' ? undefined : (navigator.languages?.[0] ?? navigator.language);
  return regionOf(shell?.regionLocale) ?? regionOf(first);
}

let pinned: string | undefined;

/** Sets the format locale in a worker, which reads neither the UI Language nor the desktop region. The page sends its own. */
export function pinFormatLocale(locale: string | undefined): void {
  pinned = locale;
}

/** The format locale of a text in `language`: that language with the device region. */
export function formatLocaleFor(language: string): string {
  return pinned ?? formatLocaleOf(language, deviceRegion());
}

/** The locale every date, number and list on screen is formatted in: the UI Language with the device region. */
export function formatLocale(): string {
  return formatLocaleFor(i18n.language || ENGLISH);
}

const formatters = new Map<string, Intl.DateTimeFormat | Intl.NumberFormat | Intl.ListFormat>();

function cached<T extends Intl.DateTimeFormat | Intl.NumberFormat | Intl.ListFormat>(kind: string, locale: string, options: object, make: () => T): T {
  const key = `${kind}|${locale}|${JSON.stringify(options)}`;
  let formatter = formatters.get(key) as T | undefined;
  if (!formatter) formatters.set(key, formatter = make());
  return formatter;
}

/** A date and a time in numbers, with seconds. */
export const DATE_AND_TIME: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' };

/** A time with seconds. */
export const TIME_WITH_SECONDS: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: 'numeric', second: 'numeric' };

/** A date formatter in the format locale, or in `locale`. */
export function dateFormat(options: Intl.DateTimeFormatOptions = {}, locale = formatLocale()): Intl.DateTimeFormat {
  return cached('date', locale, options, () => new Intl.DateTimeFormat(locale, options));
}

/**
 * A date, or a date and time, in the format locale. With no options, the date alone in numbers.
 * A date that cannot be read gives the platform's own "Invalid Date" text, never a throw.
 */
export function formatDate(date: Date | number, options: Intl.DateTimeFormatOptions = {}, locale = formatLocale()): string {
  // `Intl` throws on an invalid time, and a stored or server date can be unreadable.
  if (Number.isNaN(new Date(date).getTime())) return String(new Date(NaN));
  return dateFormat(options, locale).format(date);
}

/** A number in the format locale. With no options, every decimal of the value shows. */
export function formatNumber(value: number, options: Intl.NumberFormatOptions = EVERY_DECIMAL, locale = formatLocale()): string {
  return cached('number', locale, options, () => new Intl.NumberFormat(locale, options)).format(value);
}

/** Items joined as a list in the format locale: "a, b, and c" for a conjunction, "a, b, or c" for a disjunction. */
export function formatList(items: Iterable<string>, type: Intl.ListFormatType = 'conjunction', locale = formatLocale()): string {
  return listFormat(type, locale).format(items);
}

function listFormat(type: Intl.ListFormatType, locale: string): Intl.ListFormat {
  return cached('list', locale, { type }, () => new Intl.ListFormat(locale, { type }));
}

/** Items of any kind, such as React nodes, joined as `formatList` joins text: the items in order, with the list's words between them. */
export function formatListParts<T>(items: readonly T[], type: Intl.ListFormatType = 'conjunction', locale = formatLocale()): (T | string)[] {
  const parts = listFormat(type, locale).formatToParts(items.map((_, i) => String(i)));
  return parts.map((part) => (part.type === 'element' ? items[Number(part.value)] : part.value));
}
