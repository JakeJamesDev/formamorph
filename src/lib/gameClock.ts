/**
 * In-world clock formatting: turns elapsed story hours into the labels the AI reads.
 *
 * Memory is accurate about what happened and silent about when — digests ride as an undated chronicle,
 * so the model cannot tell an hour ago from three weeks ago and invents. This module renders a memory's
 * position in story time both ways, absolute ("Day 3, evening") and relative ("two days ago"), because
 * models are unreliable at deriving either from the other.
 *
 * Pure and React-free. The clock's *source* is deliberately not here: callers hand in a `hoursAt`
 * resolver, so the flat hour-per-turn the game advances today and a measured per-turn delta later are
 * the same seam. Design: docs-internal/designs/time-system/design.md.
 */

import { i18n } from '@/i18n/instance';
import type { StatClock } from '@/lib/statCodeExecutor';
import type { Daypart } from '@/types';
import { fixedEnglish } from '@/lib/fixedEnglish';
import type { ResponseSchema } from '@/lib/aiRequest/responseSchema';
import { parseJsonReply } from '@/lib/aiRequest/jsonReply';

/** The story's time frame. Not authored anywhere yet — every field falls back to its default. */
export interface WorldCalendar {
  /** Hour of day the story opens at, 0..hoursPerDay-1. */
  startHour?: number;
  /** Hours in one day. */
  hoursPerDay?: number;
}

export const DEFAULT_START_HOUR = 8;
export const DEFAULT_HOURS_PER_DAY = 24;

/** The calendar of a story that opens at `startHour`; null is the default hour. */
export const calendarFrom = (startHour: number | null): WorldCalendar | undefined =>
  (startHour === null ? undefined : { startHour });

/** Hours the game charges per turn while the clock is flat — also the fallback whenever the measuring
 *  pass is off, fails, or replies with something unparseable. Falling back to the pre-feature constant
 *  means a broken clock plays exactly like the old game rather than freezing or lurching. */
export const FLAT_HOURS_PER_TURN = 1;

/** Ceiling on one turn's measured delta. A hallucinated "500 years pass" must not detonate the whole
 *  chronicle, and no single turn legitimately spans more than a year. Over-range replies fall back. */
export const MAX_TURN_HOURS = 8760;

/** Counts the models actually write out in words rather than digits ("five minutes" was a third of one
 *  probe case's replies). Small values only — nobody spells out "seventeen". */
const WORD_NUMBERS: Record<string, number> = {
  zero: 0, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
const WORD_PATTERN = Object.keys(WORD_NUMBERS).join('|');

// eslint-disable-next-line no-restricted-syntax -- unit ids by the letter a reply writes
const UNIT_NAMES: Record<string, TurnTimeUnit> = { m: 'minutes', h: 'hours', d: 'days', w: 'weeks' };

/** A time of day a scene can run until. */
// eslint-disable-next-line no-restricted-syntax -- anchor ids the clock pass writes
export const CLOCK_ANCHORS = ['dawn', 'morning', 'noon', 'afternoon', 'evening', 'nightfall', 'midnight'] as const;
export type ClockAnchor = (typeof CLOCK_ANCHORS)[number];

/** A length of story time as the clock pass wrote it. */
export interface ClockAmount {
  count: number;
  unit: TurnTimeUnit;
}

/** What the clock pass answered: the time of day the scene runs until, and how long it took. Either may be
 *  missing; a reading with neither is no reading. */
export interface ClockReading {
  anchor: ClockAnchor | null;
  amount: ClockAmount | null;
}

/** A count with an optional unit, anywhere in `text`. A bare number means hours. */
function parseCount(text: string): ClockAmount | null {
  const m = text.match(
    new RegExp(`(-?\\d+(?:\\.\\d+)?|${WORD_PATTERN})\\s*(minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|wks?|w)?\\b`, 'i'),
  );
  if (!m) return null;
  const raw = m[1].toLowerCase();
  // A spelled-out count needs its unit: a bare "a"/"one" in prose is not a measurement.
  if (raw in WORD_NUMBERS && !m[2]) return null;
  const count = raw in WORD_NUMBERS ? WORD_NUMBERS[raw] : Number(m[1]);
  if (!Number.isFinite(count) || count < 0) return null;
  return { count, unit: m[2] ? UNIT_NAMES[m[2][0].toLowerCase()] : 'hours' };
}

/**
 * Read the clock pass's text reply. Accepts `until dawn` and the other anchors, and a count with an optional
 * unit (`0`, `15m`, `2h`, `3 days`, `five minutes`) anywhere in the reply, since small models append stray
 * prose. Null when neither reads, which callers resolve to FLAT_HOURS_PER_TURN, never to zero.
 */
export function parseClockReading(reply: string): ClockReading | null {
  const text = reply || '';
  const until = text.match(new RegExp(`\\buntil\\s+(?:the\\s+)?(?:next\\s+)?(${CLOCK_ANCHORS.join('|')})\\b`, 'i'));
  const amount = parseCount(until ? text.replace(until[0], ' ') : text);
  if (!until && !amount) return null;
  return { anchor: until ? (until[1].toLowerCase() as ClockAnchor) : null, amount };
}

/** The clock pass's text reply format, which rides after the user message out of the author's reach. */
export const CLOCK_TEXT_FORMAT = fixedEnglish(`

Write how long it took as a count followed by its unit: m for minutes, h for hours, d for days, w for weeks. Always write the count first - a bare unit letter is not an answer. When the passage ends at a time of day rather than after a length of time, answer with the word until and that time of day instead of a count. The times of day are: ${CLOCK_ANCHORS.join(', ')}. Your entire reply is that count and its unit, or until and a time of day, with nothing before or after it.`);

/** The clock pass's reply schema: the anchor first, then the unit before its count. */
export const clockReadingSchema = (): ResponseSchema => ({
  name: 'time_passed',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['lasts_until', 'unit', 'count'],
    properties: {
      // eslint-disable-next-line i18next/no-literal-string -- schema enum value
      lasts_until: { type: 'string', enum: ['none', ...CLOCK_ANCHORS] },
      unit: { type: 'string', enum: [...TURN_TIME_UNITS] },
      count: { type: 'integer', minimum: 0 },
    },
  },
});

/** The schema request's reply format, which describes the fields. */
export const CLOCK_SCHEMA_FORMAT = fixedEnglish(`

Answer with three fields:
- lasts_until: when the passage runs on until a time of day it shows or names, that time of day. Otherwise none. The time of day the scene happens at is not enough on its own. A time of day that someone only says, writes or plans for is none.
- unit and count: how long it took. Choose the unit first - minutes, hours, days, weeks - then the whole number of that unit.`);

/** A schema reply's reading: a count of 0 beside an anchor is still a count. */
function jsonClockReading(reply: Record<string, unknown>): ClockReading | null {
  const { lasts_until: until, unit, count } = reply;
  const anchor = CLOCK_ANCHORS.find((a) => a === until) ?? null;
  const amount = typeof count === 'number' && Number.isInteger(count) && count >= 0 && isTurnTimeUnit(unit)
    ? { count, unit } : null;
  return anchor || amount ? { anchor, amount } : null;
}

/** The clock pass's reply from either request: a JSON object reads as the schema reply, anything else as text. */
export function parseClockReply(raw: string): ClockReading | null {
  const parsed = parseJsonReply(raw);
  return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
    ? jsonClockReading(parsed as Record<string, unknown>) : parseClockReading(raw);
}

/** Where an anchor falls, as a fraction of the day: its daypart's start (nightfall starts night), noon at half, midnight at the end. */
function anchorFraction(anchor: ClockAnchor): number {
  if (anchor === 'noon') return 1 / 2;
  if (anchor === 'midnight') return 1;
  const part: Daypart = anchor === 'nightfall' ? 'night' : anchor;
  return DAYPART_STARTS.find(([, d]) => d === part)?.[0] ?? 0;
}

/** Whole calendar days a count names: days and weeks directly, smaller units by filling days. */
function countedCalendarDays(amount: { count: number; unit: TurnTimeUnit }, hoursPerDay: number): number {
  if (amount.unit === 'days') return amount.count;
  if (amount.unit === 'weeks') return amount.count * 7;
  return (amount.count * TURN_TIME_UNIT_HOURS[amount.unit]) / hoursPerDay;
}

/** An anchor further ahead than this share of a day, beside a sub-day count, names the time it already is. */
const ANCHOR_GUARD_FRACTION = 20 / 24;

/**
 * The hours a reading costs, measured from the clock at the turn's start. An anchor runs forward to its next
 * occurrence (a full day when the clock stands on it), and a count of whole days adds the days beyond the
 * first. An anchor more than 20 of 24 hours ahead with a sub-day count costs the count instead. Null when
 * nothing is countable or the result passes MAX_TURN_HOURS.
 */
export function readingHours(reading: ClockReading, startElapsed: number, calendar?: WorldCalendar): number | null {
  const { anchor, amount } = reading;
  const countedHours = amount && amount.count * TURN_TIME_UNIT_HOURS[amount.unit];
  let hours = countedHours;
  if (anchor) {
    const { hoursPerDay } = resolve(calendar);
    const minutesPerDay = hoursPerDay * 60;
    const startMinute = storyMinute(startElapsed, calendar) % minutesPerDay;
    const anchorMinute = Math.round(anchorFraction(anchor) * minutesPerDay) % minutesPerDay;
    const minutesAhead = (anchorMinute - startMinute + minutesPerDay) % minutesPerDay || minutesPerDay;
    const countedDays = amount ? countedCalendarDays(amount, hoursPerDay) : null;
    const countWins = minutesAhead > ANCHOR_GUARD_FRACTION * minutesPerDay && countedDays !== null && countedDays < 1;
    if (!countWins) hours = minutesAhead / 60 + Math.max(0, Math.floor(countedDays ?? 0) - 1) * hoursPerDay;
  }
  return hours !== null && hours <= MAX_TURN_HOURS ? hours : null;
}

/** The dayparts the opening-time pass may answer with — exactly the set `daypart()` emits, so the answer
 *  round-trips back through it. `night` maps to late evening rather than the small hours: an opening that
 *  reads as night is usually an evening still going, and seeding 22:00 leaves a realistic stretch before
 *  dawn instead of sprinting into sunrise. */
export const OPENING_HOURS: Record<string, number> = {
  night: 22, dawn: 6, morning: 9, midday: 12, afternoon: 15, evening: 19,
};

/**
 * Read the opening-time pass's reply into an hour of day. The pass picks a daypart word rather than a clock
 * reading — a small model chooses from six words reliably and cannot do calendar arithmetic — and anything
 * outside the set is rejected rather than coerced, so a garbled reply falls back to the shipped start hour
 * instead of seeding a confident wrong time. Probed on the cloud tier: measured across two 12-run passes,
 * the model never once declined to answer and resolved five test worlds to three or four distinct dayparts,
 * so a forced pick carries real information rather than restating the default (opening-time-probe.mjs).
 */
export function parseOpeningDaypart(reply: string): number | null {
  const m = (reply || '').toLowerCase().match(new RegExp(`\\b(${Object.keys(OPENING_HOURS).join('|')})\\b`));
  return m ? OPENING_HOURS[m[1]] : null;
}

/** Elapsed hours at a message-history position under the flat clock. `pos` is the `BandTurn.index` /
 *  `MemoryNote.anchorTurn` domain: assistant messages sit at odd indices, so every two positions is one
 *  turn, and a note anchored mid-pair belongs to the turn that just closed. */
export function flatHoursAt(pos: number): number {
  return Math.ceil(Math.max(0, pos) / 2) * FLAT_HOURS_PER_TURN;
}

function resolve(calendar?: WorldCalendar) {
  const hoursPerDay = Math.max(1, Math.round(calendar?.hoursPerDay ?? DEFAULT_HOURS_PER_DAY));
  const rawStart = calendar?.startHour ?? DEFAULT_START_HOUR;
  // A start hour outside the day wraps rather than throwing — an authored 26 on a 24-hour day is a typo,
  // not a reason to lose the clock.
  const startHour = ((Math.round(rawStart) % hoursPerDay) + hoursPerDay) % hoursPerDay;
  return { hoursPerDay, startHour };
}

/** Calendar position after `elapsed` story hours: 1-based day, plus the hour within that day. */
export function dayAndHour(elapsed: number, calendar?: WorldCalendar): { day: number; hour: number } {
  const { hoursPerDay, startHour } = resolve(calendar);
  const total = Math.max(0, elapsed) + startHour;
  return { day: Math.floor(total / hoursPerDay) + 1, hour: total % hoursPerDay };
}

/** Every daypart `daypart()` emits, in clock order from midnight. */
// eslint-disable-next-line no-restricted-syntax -- daypart ids
export const DAYPARTS: readonly Daypart[] = ['night', 'dawn', 'morning', 'midday', 'afternoon', 'evening'];

export const isDaypart = (v: unknown): v is Daypart => typeof v === 'string' && (DAYPARTS as readonly string[]).includes(v);

/** `dayparts` once each, in clock order. */
export const daypartSet = (dayparts: readonly Daypart[]): Daypart[] => DAYPARTS.filter((d) => dayparts.includes(d));

/** Coarse time of day. Deliberately not a clock reading: an exact numeral in context is a parrotable
 *  value — small models echo it back into the prose — and the narration only ever needs the daypart.
 *  Boundaries are fractions of the day, so a non-24-hour calendar divides the same way. */
export function daypart(hour: number, calendar?: WorldCalendar): Daypart {
  const { hoursPerDay } = resolve(calendar);
  const f = ((hour % hoursPerDay) + hoursPerDay) % hoursPerDay / hoursPerDay;
  let part: Daypart = 'night';
  for (const [start, next] of DAYPART_STARTS) if (f >= start) part = next;
  return part;
}

/** Where each daypart after midnight's night begins, as a fraction of the day: whole hours of a 24-hour day. */
/* eslint-disable no-restricted-syntax -- daypart ids */
const DAYPART_STARTS: readonly (readonly [number, Daypart])[] = [
  [6 / 24, 'dawn'], [8 / 24, 'morning'], [11 / 24, 'midday'], [13 / 24, 'afternoon'], [17 / 24, 'evening'], [20 / 24, 'night'],
];
/* eslint-enable no-restricted-syntax */

export const MINUTES_PER_DAY = 24 * 60;

/** The daypart edges of a 24-hour day, in minutes from midnight, rounded to the minute. */
const DAYPART_EDGE_MINUTES: readonly number[] = DAYPART_STARTS.map(([f]) => Math.round(f * MINUTES_PER_DAY));

/** Where each daypart begins in a 24-hour day, in minutes from midnight. */
export const DAYPART_START_MINUTE = Object.fromEntries(
  DAYPART_STARTS.map(([f, d]) => [d, Math.round(f * MINUTES_PER_DAY)]),
) as Record<Daypart, number>;

/** The hour a daypart begins at on a 24-hour day: what an authored start time stores. */
export const daypartStartHour = (part: Daypart): number => DAYPART_START_MINUTE[part] / 60;

/** The first daypart edge after story minute `minute`. */
export function nextDaypartEdge(minute: number): number {
  const day = Math.floor(minute / MINUTES_PER_DAY) * MINUTES_PER_DAY;
  for (const base of [day, day + MINUTES_PER_DAY]) {
    for (const edge of DAYPART_EDGE_MINUTES) if (base + edge > minute) return base + edge;
  }
  return day + 2 * MINUTES_PER_DAY; // unreachable: tomorrow always has an edge
}

/** Minutes since midnight of day 1 after `elapsed` story hours, on the rounded minute `clockReading` uses:
 *  the absolute time the position engine counts in. */
export const storyMinute = (elapsed: number, calendar?: WorldCalendar): number =>
  Math.round((Math.max(0, elapsed) + resolve(calendar).startHour) * 60);

/** Elapsed story hours at story minute `minute`, never before the opening. */
export const elapsedAtMinute = (minute: number, calendar?: WorldCalendar): number =>
  Math.max(0, (minute - storyMinute(0, calendar)) / 60);

/** Whether two clock readings fall on the same story minute. */
export const sameStoryMinute = (a: number, b: number, calendar?: WorldCalendar): boolean =>
  storyMinute(a, calendar) === storyMinute(b, calendar);

/** The next start of `part` strictly after `elapsed`, as elapsed hours. */
export function untilDaypart(part: Daypart, elapsed: number, calendar?: WorldCalendar): number {
  const now = storyMinute(elapsed, calendar);
  const dayStart = Math.floor(now / MINUTES_PER_DAY) * MINUTES_PER_DAY;
  const at = dayStart + DAYPART_START_MINUTE[part];
  return elapsedAtMinute(at > now ? at : at + MINUTES_PER_DAY, calendar);
}

/** Elapsed story hours at `hour:minute` on 1-based `day`, never before the opening. */
export const elapsedAtDayTime = (day: number, hour: number, minute: number, calendar?: WorldCalendar): number =>
  elapsedAtMinute((day - 1) * MINUTES_PER_DAY + hour * 60 + minute, calendar);

/** The latest a wait from `now` may reach: one year past `now`, or past `mergedFrom`, the start of the entry it merges into. */
export const waitCeiling = (now: number, mergedFrom?: number): number => Math.min(now, mergedFrom ?? now) + MAX_TURN_HOURS;

/** The earliest a clock edit from `now` may reach: the opening, and no more than a year before `now` or `mergedFrom`. */
export const clockFloor = (now: number, mergedFrom?: number): number => Math.max(0, Math.max(now, mergedFrom ?? now) - MAX_TURN_HOURS);

/** `target` held between `clockFloor` and `waitCeiling`: where a clock edit from `now` may go. */
export const clampClockEdit = (target: number, now: number, mergedFrom?: number): number =>
  Math.min(waitCeiling(now, mergedFrom), Math.max(clockFloor(now, mergedFrom), target));

/** The daypart after `elapsed` story hours, read off the rounded minute the clock stamp and scripts share. */
export const daypartAt = (elapsed: number, calendar?: WorldCalendar): Daypart => clockReading(elapsed, calendar).daypart;

/** The story hours `clock` stands at. */
export const clockHours = (clock: StatClock): number => clock.elapsedHours ?? clock.deltaHours ?? FLAT_HOURS_PER_TURN;

/** `clock` after a script advances it by `minutes`. The advances replace the turn's own duration, as the commit lands
 *  them, and each one moves the turn's end and its length together, so `previous` keeps the turn's start. */
export function advancedStatClock(clock: StatClock, minutes: number): StatClock {
  const delta = clock.deltaHours ?? FLAT_HOURS_PER_TURN;
  const advanced = (clock.advancedHours ?? 0) + minutes / 60;
  return { ...clock, advancedHours: advanced, deltaHours: advanced, elapsedHours: clockHours(clock) - delta + advanced };
}

/** The daypart a story opens at when nothing set its hour: what authoring lenses read. */
export const OPENING_DAYPART: Daypart = daypart(DEFAULT_START_HOUR);

/** Absolute position in story time as the AI reads it, e.g. `Day 3, evening`: fixed English (Q7). A screen reads `absoluteLabel`. */
export function formatAbsolute(elapsed: number, calendar?: WorldCalendar): string {
  return formatStoryTime(elapsed, calendar, 'daypart', true);
}

/** How a story-time reading shows the time: the daypart, or a 24- or 12-hour clock. */
export type ClockStyle = 'daypart' | '24h' | '12h';

/** Story time in `style`, with or without the day, as a prompt reads it: `Day 3, evening`, `19:00`, `Day 3, 7:00 PM`.
 *  Fixed English (Q7); a screen reads `storyTimeLabel`. */
export function formatStoryTime(elapsed: number, calendar: WorldCalendar | undefined, style: ClockStyle, withDay: boolean): string {
  let day: number;
  let time: string;
  if (style === 'daypart') {
    const reading = dayAndHour(elapsed, calendar);
    day = reading.day;
    time = daypart(reading.hour, calendar);
  } else {
    const reading = clockReading(elapsed, calendar);
    day = reading.day;
    const mm = String(reading.minute).padStart(2, '0');
    time = style === '24h'
      ? `${String(reading.hour).padStart(2, '0')}:${mm}`
      : `${reading.hour % 12 || 12}:${mm} ${reading.hour % 24 < 12 ? fixedEnglish('AM') : fixedEnglish('PM')}`;
  }
  return withDay ? fixedEnglish(`Day ${day}, ${time}`) : time;
}

/** Position in story time as a readable timestamp, e.g. `Day 3, 19:00`. The player-facing log wants a
 *  clock rather than a daypart: an exact numeral is a parrotable value only where a model can read it, and
 *  the log never enters context. Accumulated in whole minutes so a measured 15m delta shows, and so a
 *  moment just short of midnight rolls the day instead of printing `24:00`. */
export function formatClock(elapsed: number, calendar?: WorldCalendar): string {
  return formatStoryTime(elapsed, calendar, '24h', true);
}

/** Day, hour and minute after `elapsed` story hours, all from one rounded minute count, so `formatClock`'s
 *  stamp, a script's `clock` and its daypart agree and the minute never reads 60. */
export function clockReading(elapsed: number, calendar?: WorldCalendar): { day: number; hour: number; minute: number; daypart: Daypart } {
  const { hoursPerDay, startHour } = resolve(calendar);
  const minutesPerDay = hoursPerDay * 60;
  const total = Math.round((Math.max(0, elapsed) + startHour) * 60);
  const within = total % minutesPerDay;
  return {
    day: Math.floor(total / minutesPerDay) + 1,
    hour: Math.floor(within / 60),
    minute: within % 60,
    daypart: daypart(within / 60, calendar),
  };
}

// eslint-disable-next-line no-restricted-syntax -- prompt copy (Q7): number words of the AI's relative stamp
const NUMBER_WORDS = ['', '', 'two', 'three', 'four', 'five', 'six'];

/** How long ago `then` was, from `now`, in the phrasing a person would use. Measured in calendar days
 *  rather than raw hours so "yesterday" means the previous day, not 24 hours back. */
export function formatRelative(then: number, now: number, calendar?: WorldCalendar): string {
  const gapHours = Math.max(0, now - then);
  const dayGap = dayAndHour(now, calendar).day - dayAndHour(Math.min(then, now), calendar).day;
  if (dayGap <= 0) return gapHours < 1 ? fixedEnglish('moments ago') : fixedEnglish('earlier today');
  if (dayGap === 1) return fixedEnglish('yesterday');
  if (dayGap < 7) return fixedEnglish(`${NUMBER_WORDS[dayGap]} days ago`);
  if (dayGap < 14) return fixedEnglish('about a week ago');
  if (dayGap < 60) return fixedEnglish(`about ${Math.round(dayGap / 7)} weeks ago`);
  return fixedEnglish(`about ${Math.round(dayGap / 30)} months ago`);
}

/** Both readings of a remembered moment, unadorned, as a prompt reads them. A screen reads `stampPlainLabel`. */
export function formatStampPlain(then: number, now: number, calendar?: WorldCalendar): string {
  return `${formatAbsolute(then, calendar)} — ${formatRelative(then, now, calendar)}`;
}

/** A daypart as a screen names it inside a sentence: `evening`. */
export function daypartWord(part: Daypart): string {
  switch (part) {
    case 'night': return i18n.t(($) => $.game.gameClock.dayparts.night);
    case 'dawn': return i18n.t(($) => $.game.gameClock.dayparts.dawn);
    case 'morning': return i18n.t(($) => $.game.gameClock.dayparts.morning);
    case 'midday': return i18n.t(($) => $.game.gameClock.dayparts.midday);
    case 'afternoon': return i18n.t(($) => $.game.gameClock.dayparts.afternoon);
    case 'evening': return i18n.t(($) => $.game.gameClock.dayparts.evening);
  }
}

/** Story time in `style` as the player reads it, in the UI Language: `Day 3, evening`, `19:00`, `Day 3, 7:00 PM`. */
export function storyTimeLabel(elapsed: number, calendar: WorldCalendar | undefined, style: ClockStyle, withDay: boolean): string {
  let day: number;
  let time: string;
  if (style === 'daypart') {
    const reading = dayAndHour(elapsed, calendar);
    day = reading.day;
    time = daypartWord(daypart(reading.hour, calendar));
  } else {
    const reading = clockReading(elapsed, calendar);
    day = reading.day;
    const minute = String(reading.minute).padStart(2, '0');
    const hour = String(reading.hour % 12 || 12);
    time = style === '24h' ? `${String(reading.hour).padStart(2, '0')}:${minute}`
      : reading.hour % 24 < 12 ? i18n.t(($) => $.game.gameClock.am, { hour, minute })
        : i18n.t(($) => $.game.gameClock.pm, { hour, minute });
  }
  return withDay ? i18n.t(($) => $.game.gameClock.dayTime, { day, time }) : time;
}

/** `formatAbsolute` as the player reads it: `Day 3, evening`. */
export const absoluteLabel = (elapsed: number, calendar?: WorldCalendar): string => storyTimeLabel(elapsed, calendar, 'daypart', true);

/** `formatClock` as the player reads it: `Day 3, 19:00`. */
export const clockLabel = (elapsed: number, calendar?: WorldCalendar): string => storyTimeLabel(elapsed, calendar, '24h', true);

/** `formatRelative` as the player reads it, in the UI Language. */
export function relativeLabel(then: number, now: number, calendar?: WorldCalendar): string {
  const gapHours = Math.max(0, now - then);
  const dayGap = dayAndHour(now, calendar).day - dayAndHour(Math.min(then, now), calendar).day;
  if (dayGap <= 0) return gapHours < 1 ? i18n.t(($) => $.game.gameClock.relative.momentsAgo) : i18n.t(($) => $.game.gameClock.relative.earlierToday);
  switch (dayGap) {
    case 1: return i18n.t(($) => $.game.gameClock.relative.yesterday);
    case 2: return i18n.t(($) => $.game.gameClock.relative.twoDaysAgo);
    case 3: return i18n.t(($) => $.game.gameClock.relative.threeDaysAgo);
    case 4: return i18n.t(($) => $.game.gameClock.relative.fourDaysAgo);
    case 5: return i18n.t(($) => $.game.gameClock.relative.fiveDaysAgo);
    case 6: return i18n.t(($) => $.game.gameClock.relative.sixDaysAgo);
  }
  if (dayGap < 14) return i18n.t(($) => $.game.gameClock.relative.aboutAWeekAgo);
  if (dayGap < 60) return i18n.t(($) => $.game.gameClock.relative.aboutWeeksAgo, { count: Math.round(dayGap / 7) });
  return i18n.t(($) => $.game.gameClock.relative.aboutMonthsAgo, { count: Math.round(dayGap / 30) });
}

/** `formatStampPlain` as the player reads it, in the UI Language. */
export const stampPlainLabel = (then: number, now: number, calendar?: WorldCalendar): string =>
  i18n.t(($) => $.game.gameClock.stampPlain, { absolute: absoluteLabel(then, calendar), relative: relativeLabel(then, now, calendar) });

/** The label a remembered moment carries into context: both readings, in brackets, ready to prefix a
 *  digest. Empty when the moment is the present one — a stamp on the live scene is noise. */
export function formatStamp(then: number, now: number, calendar?: WorldCalendar): string {
  return `[${formatStampPlain(then, now, calendar)}]`;
}

/**
 * Elapsed hours at each message position, accumulated from each turn's narrated duration plus its signed
 * clock offset. A turn with no recorded duration (pre-feature save, clock off, or a failed measurement)
 * charges the flat hour. The resolver reads the total as of the last turn at or before `pos`, the rule
 * `flatHoursAt` encodes.
 */
export function hoursByPosition(turns: Array<{ index: number; timeDelta?: number; clockOffset?: number }>): (pos: number) => number {
  const marks: Array<{ index: number; hours: number }> = [];
  let acc = 0;
  for (const t of [...turns].sort((a, b) => a.index - b.index)) {
    acc += (t.timeDelta ?? FLAT_HOURS_PER_TURN) + (t.clockOffset ?? 0);
    marks.push({ index: t.index, hours: acc });
  }
  return (pos) => {
    let hours = 0;
    for (const m of marks) {
      if (m.index > pos) break;
      hours = m.hours;
    }
    return hours;
  };
}

/** A stamp resolver over message-history positions, for the digest band. `hoursAt` maps a position to
 *  elapsed story hours (flat today, measured later); `nowHours` is the live clock. */
export function buildStamper(args: {
  nowHours: number;
  hoursAt?: (pos: number) => number;
  calendar?: WorldCalendar;
}): (pos: number) => string {
  const { nowHours, hoursAt = flatHoursAt, calendar } = args;
  return (pos) => formatStamp(hoursAt(pos), nowHours, calendar);
}

/** The present moment as a sentence for the recap's now-line closer. */
export function formatNow(nowHours: number, calendar?: WorldCalendar): string {
  return fixedEnglish(`It is now ${formatAbsolute(nowHours, calendar)}.`);
}

// eslint-disable-next-line no-restricted-syntax -- unit ids
export const TURN_TIME_UNITS = ['minutes', 'hours', 'days', 'weeks'] as const;
export type TurnTimeUnit = (typeof TURN_TIME_UNITS)[number];
const isTurnTimeUnit = (value: unknown): value is TurnTimeUnit => TURN_TIME_UNITS.some((u) => u === value);
export const TURN_TIME_UNIT_HOURS: Record<TurnTimeUnit, number> = { minutes: 1 / 60, hours: 1, days: 24, weeks: 168 };

const isWhole = (n: number) => Math.abs(n - Math.round(n)) < 1e-6;

/** A span of story hours as its two largest parts, rounded up to the minute: "1 h 20 min", "2 d 3 h". */
export function formatTimeLeft(hours: number): string {
  const parts = timeParts(Math.max(1, Math.ceil(hours * 60 - 1e-6)));
  const first = parts.findIndex(([n]) => n > 0);
  return parts.slice(first, first + 2).filter(([n]) => n > 0).map(([n, unit]) => unit(n)).join(' ');
}

/** A span of story hours in every unit, to the minute: `1 d 4 h 15 min`. */
export function formatSpan(hours: number): string {
  return timeParts(Math.round(Math.abs(hours) * 60)).filter(([n]) => n > 0).map(([n, unit]) => unit(n)).join(' ');
}

function timeParts(minutes: number): [number, (n: number) => string][] {
  return [
    [Math.floor(minutes / 1440), (days) => i18n.t(($) => $.game.gameClock.timeLeft.days, { days })],
    [Math.floor((minutes % 1440) / 60), (hours) => i18n.t(($) => $.game.gameClock.timeLeft.hours, { hours })],
    [minutes % 60, (mins) => i18n.t(($) => $.game.gameClock.timeLeft.minutes, { minutes: mins })],
  ];
}

/** Hours as an amount in the largest unit that holds it whole. Zero reads as hours. */
export function splitTurnHours(hours: number): { amount: string; unit: TurnTimeUnit } {
  if (hours === 0) return { amount: '0', unit: 'hours' };
  const unit = [...TURN_TIME_UNITS].reverse().find((u) => isWhole(hours / TURN_TIME_UNIT_HOURS[u])) ?? 'hours';
  const amount = hours / TURN_TIME_UNIT_HOURS[unit];
  return { amount: String(isWhole(amount) ? Math.round(amount) : amount), unit };
}

/** A typed amount in a unit as hours. Null when blank, negative, or past MAX_TURN_HOURS. */
export function joinTurnHours(amount: string, unit: TurnTimeUnit): number | null {
  if (amount.trim() === '') return null;
  const hours = Number(amount) * TURN_TIME_UNIT_HOURS[unit];
  return Number.isFinite(hours) && hours >= 0 && hours <= MAX_TURN_HOURS ? hours : null;
}
