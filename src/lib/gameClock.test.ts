import { describe, it, expect } from 'vitest';
import {
  clockFloor,
  elapsedAtDayTime,
  elapsedAtMinute,
  sameStoryMinute,
  untilDaypart,
  waitCeiling,
  parseClockReading,
  readingHours,
  splitTurnHours,
  formatTimeLeft,
  joinTurnHours,
  hoursByPosition,
  MAX_TURN_HOURS,
  FLAT_HOURS_PER_TURN,
  dayAndHour,
  daypart,
  formatAbsolute,
  formatClock,
  formatStoryTime,
  parseOpeningDaypart,
  OPENING_HOURS,
  formatRelative,
  formatStamp,
  formatNow,
  buildStamper,
  flatHoursAt,
  DEFAULT_START_HOUR,
  nextDaypartEdge,
  storyMinute,
  clockReading,
} from './gameClock';

/** The hours an unanchored text reply costs: the parser and the resolver the turn commit runs. */
const countHours = (reply: string): number | null => {
  const reading = parseClockReading(reply);
  return reading && readingHours(reading, 0);
};

describe('storyMinute', () => {
  it('counts minutes from midnight of day 1, on the minute the clock stamp shows', () => {
    expect(storyMinute(0)).toBe(DEFAULT_START_HOUR * 60);
    expect(storyMinute(0.25, { startHour: 22 })).toBe(22 * 60 + 15);
    expect(storyMinute(26)).toBe(24 * 60 + 10 * 60);
    expect(formatClock(1.5)).toBe('Day 1, 09:30');
    expect(storyMinute(1.5)).toBe(9 * 60 + 30);
  });
});

describe('nextDaypartEdge', () => {
  it('returns the first daypart edge after a minute, where daypart() changes', () => {
    expect(nextDaypartEdge(10 * 60)).toBe(660);
    expect(daypart(659 / 60)).toBe('morning');
    expect(daypart(660 / 60)).toBe('midday');
    expect(nextDaypartEdge(660)).toBe(780);
    expect(nextDaypartEdge(23 * 60)).toBe(1440 + 360); // night runs past midnight to dawn
    expect(nextDaypartEdge(3 * 1440 + 100)).toBe(3 * 1440 + 360);
  });
});

describe('flatHoursAt', () => {
  it('charges one hour per user/assistant pair', () => {
    expect(flatHoursAt(1)).toBe(1); // first assistant message
    expect(flatHoursAt(3)).toBe(2);
    expect(flatHoursAt(9)).toBe(5);
  });

  it('places a note anchored mid-pair on the turn that just closed', () => {
    // anchorTurn is the history length at creation: 4 messages = 2 completed turns.
    expect(flatHoursAt(4)).toBe(2);
    expect(flatHoursAt(0)).toBe(0);
  });

  it('never goes negative', () => {
    expect(flatHoursAt(-5)).toBe(0);
  });
});

describe('dayAndHour', () => {
  it('opens on day 1 at the calendar start hour', () => {
    expect(dayAndHour(0)).toEqual({ day: 1, hour: DEFAULT_START_HOUR });
  });

  it('rolls to the next day once the start offset plus elapsed passes midnight', () => {
    expect(dayAndHour(15)).toEqual({ day: 1, hour: 23 });
    expect(dayAndHour(16)).toEqual({ day: 2, hour: 0 });
    expect(dayAndHour(40)).toEqual({ day: 3, hour: 0 });
  });

  it('honors a short day', () => {
    expect(dayAndHour(0, { hoursPerDay: 10, startHour: 2 })).toEqual({ day: 1, hour: 2 });
    expect(dayAndHour(8, { hoursPerDay: 10, startHour: 2 })).toEqual({ day: 2, hour: 0 });
  });

  it('wraps an out-of-range start hour instead of losing the clock', () => {
    expect(dayAndHour(0, { startHour: 26 })).toEqual({ day: 1, hour: 2 });
    expect(dayAndHour(0, { startHour: -1 })).toEqual({ day: 1, hour: 23 });
  });
});

describe('parseOpeningDaypart', () => {
  it('reads every word in the closed set', () => {
    expect(parseOpeningDaypart('dawn')).toBe(OPENING_HOURS.dawn);
    expect(parseOpeningDaypart('morning')).toBe(OPENING_HOURS.morning);
    expect(parseOpeningDaypart('midday')).toBe(OPENING_HOURS.midday);
    expect(parseOpeningDaypart('afternoon')).toBe(OPENING_HOURS.afternoon);
    expect(parseOpeningDaypart('evening')).toBe(OPENING_HOURS.evening);
    expect(parseOpeningDaypart('night')).toBe(OPENING_HOURS.night);
  });

  it('tolerates the stray prose small models append', () => {
    expect(parseOpeningDaypart('  Evening.')).toBe(OPENING_HOURS.evening);
    expect(parseOpeningDaypart('The scene takes place at night.')).toBe(OPENING_HOURS.night);
  });

  it('rejects a broad word rather than coercing it — the cloud model answers "day" unprompted', () => {
    expect(parseOpeningDaypart('day')).toBeNull();
    expect(parseOpeningDaypart('daytime')).toBeNull();
  });

  it('rejects anything else, so a garbled reply falls back to the default start hour', () => {
    expect(parseOpeningDaypart('')).toBeNull();
    expect(parseOpeningDaypart('unstated')).toBeNull();
    expect(parseOpeningDaypart('14:00')).toBeNull();
  });

  it('maps night to late evening, so an opening at night is not minutes from sunrise', () => {
    const hour = parseOpeningDaypart('night')!;
    expect(daypart(hour)).toBe('night');
    // Seeded as the opening hour, the story stays dark for a realistic stretch rather than hours.
    expect(dayAndHour(0, { startHour: hour })).toEqual({ day: 1, hour: 22 });
  });

  it('round-trips every answer back through daypart(), so the sets cannot drift apart', () => {
    for (const [word, hour] of Object.entries(OPENING_HOURS)) {
      expect(daypart(hour)).toBe(word);
    }
  });

  it('opens on day 1 whatever the answer, including the small hours', () => {
    for (const hour of Object.values(OPENING_HOURS)) {
      expect(dayAndHour(0, { startHour: hour }).day).toBe(1);
    }
  });
});

describe('formatStoryTime', () => {
  it('reads a 12-hour clock across midnight and noon', () => {
    expect(formatStoryTime(16, undefined, '12h', true)).toBe('Day 2, 12:00 AM');
    expect(formatStoryTime(4, undefined, '12h', true)).toBe('Day 1, 12:00 PM');
    expect(formatStoryTime(15.5, undefined, '12h', true)).toBe('Day 1, 11:30 PM');
    expect(formatStoryTime(1, undefined, '12h', true)).toBe('Day 1, 9:00 AM');
  });

  it('drops the day when asked, in every style', () => {
    expect(formatStoryTime(11, undefined, 'daypart', false)).toBe('evening');
    expect(formatStoryTime(11, undefined, '24h', false)).toBe('19:00');
    expect(formatStoryTime(11, undefined, '12h', false)).toBe('7:00 PM');
  });
});

describe('formatClock', () => {
  it('opens at the calendar start hour, zero-padded', () => {
    expect(formatClock(0)).toBe('Day 1, 08:00');
  });

  it('tracks the same day boundary dayAndHour does', () => {
    expect(formatClock(15)).toBe('Day 1, 23:00');
    expect(formatClock(16)).toBe('Day 2, 00:00');
    expect(formatClock(40)).toBe('Day 3, 00:00');
  });

  it('shows the minutes a measured sub-hour delta produces', () => {
    expect(formatClock(0.25)).toBe('Day 1, 08:15');
    expect(formatClock(1.5)).toBe('Day 1, 09:30');
  });

  it('rolls the day rather than printing a 24th hour when rounding up to midnight', () => {
    // 15h59m30s past an 08:00 start rounds to the minute, and that minute is the next day's first.
    expect(formatClock(16 - 0.5 / 60)).toBe('Day 2, 00:00');
  });

  it('honors a non-24-hour day and a custom start', () => {
    expect(formatClock(0, { hoursPerDay: 10, startHour: 2 })).toBe('Day 1, 02:00');
    expect(formatClock(8, { hoursPerDay: 10, startHour: 2 })).toBe('Day 2, 00:00');
  });

  it('never runs backwards before the start of the story', () => {
    expect(formatClock(-5)).toBe('Day 1, 08:00');
  });
});

describe('daypart', () => {
  it('names the coarse time of day', () => {
    expect(daypart(2)).toBe('night');
    expect(daypart(7)).toBe('dawn');
    expect(daypart(9)).toBe('morning');
    expect(daypart(12)).toBe('midday');
    expect(daypart(15)).toBe('afternoon');
    expect(daypart(18)).toBe('evening');
    expect(daypart(23)).toBe('night');
  });

  it('divides a non-24-hour day by the same fractions', () => {
    expect(daypart(1, { hoursPerDay: 10 })).toBe('night');
    expect(daypart(5, { hoursPerDay: 10 })).toBe('midday');
    expect(daypart(9, { hoursPerDay: 10 })).toBe('night');
  });

  it('never emits a clock reading', () => {
    for (let h = 0; h < 24; h++) expect(daypart(h)).not.toMatch(/\d/);
  });
});

describe('formatAbsolute', () => {
  it('reads as a day plus a daypart', () => {
    expect(formatAbsolute(0)).toBe('Day 1, morning');
    expect(formatAbsolute(10)).toBe('Day 1, evening');
    expect(formatAbsolute(30)).toBe('Day 2, afternoon');
  });
});

describe('formatRelative', () => {
  it('distinguishes the same day from a day gap', () => {
    expect(formatRelative(10, 10)).toBe('moments ago');
    expect(formatRelative(9, 10)).toBe('earlier today');
    // 15h in is still day 1; 16h in is day 2.
    expect(formatRelative(15, 16)).toBe('yesterday');
  });

  it('counts days in words, then weeks, then months', () => {
    expect(formatRelative(0, 40)).toBe('two days ago');
    expect(formatRelative(0, 24 * 5)).toBe('five days ago');
    expect(formatRelative(0, 24 * 8)).toBe('about a week ago');
    expect(formatRelative(0, 24 * 21)).toBe('about 3 weeks ago');
    expect(formatRelative(0, 24 * 90)).toBe('about 3 months ago');
  });

  it('treats a memory from the future as the present rather than negative time', () => {
    expect(formatRelative(50, 10)).toBe('moments ago');
  });
});

describe('formatStamp / formatNow', () => {
  it('carries both readings in one bracketed label', () => {
    expect(formatStamp(0, 40)).toBe('[Day 1, morning — two days ago]');
  });

  it('states the present as a sentence', () => {
    expect(formatNow(0)).toBe('It is now Day 1, morning.');
  });
});

describe('buildStamper', () => {
  it('maps message positions to stamps through the flat clock', () => {
    const stamp = buildStamper({ nowHours: 40 });
    expect(stamp(1)).toBe('[Day 1, morning — two days ago]');
    expect(stamp(79)).toBe('[Day 3, night — moments ago]'); // 40h elapsed + the 08:00 start = day 3, 00:00
  });

  it('takes a caller-supplied hour resolver, so a measured clock swaps in unchanged', () => {
    // Phase 2 shape: hours come from stored per-turn deltas, not the position.
    const hours = new Map([[1, 0], [3, 72]]);
    const stamp = buildStamper({ nowHours: 72, hoursAt: (p) => hours.get(p) ?? 0 });
    expect(stamp(1)).toBe('[Day 1, morning — three days ago]');
    expect(stamp(3)).toBe('[Day 4, morning — moments ago]');
  });
});

describe('clock text replies — counts', () => {
  it('reads the units the prompt asks for', () => {
    expect(countHours('15m')).toBeCloseTo(0.25);
    expect(countHours('2h')).toBe(2);
    expect(countHours('3d')).toBe(72);
    expect(countHours('2w')).toBe(336);
  });

  it('accepts spelled-out units and surrounding prose', () => {
    expect(countHours('about 3 days')).toBe(72);
    expect(countHours('45 minutes passed')).toBeCloseTo(0.75);
    expect(countHours('  6 hrs  ')).toBe(6);
  });

  it('treats a bare number as hours, the unit the game counts in', () => {
    expect(countHours('4')).toBe(4);
  });

  it('keeps a legitimate zero — a single line of dialogue costs nothing', () => {
    expect(countHours('0')).toBe(0);
    expect(countHours('0m')).toBe(0);
  });

  it('rejects nonsense and out-of-range values so callers fall back rather than lurch', () => {
    expect(countHours('')).toBeNull();
    expect(countHours('some time passed')).toBeNull();
    expect(countHours('-2h')).toBeNull();
    expect(countHours('500 weeks')).toBeNull(); // past MAX_TURN_HOURS
    expect(countHours(`${MAX_TURN_HOURS}h`)).toBe(MAX_TURN_HOURS); // the boundary itself is allowed
  });
});

describe('hoursByPosition', () => {
  const turns = [
    { index: 1, timeDelta: 0.5 },
    { index: 3, timeDelta: 8 },
    { index: 5, timeDelta: 0.25 },
  ];

  it('accumulates the measured deltas across turns', () => {
    const at = hoursByPosition(turns);
    expect(at(1)).toBe(0.5);
    expect(at(3)).toBe(8.5);
    expect(at(5)).toBe(8.75);
  });

  it('moves the turn that absorbed a clock edit and every later one by its offset', () => {
    const at = hoursByPosition([{ index: 1, timeDelta: 0.5 }, { index: 3, timeDelta: 8, clockOffset: 4 }, { index: 5, timeDelta: 0.25 }]);
    expect(at(1)).toBe(0.5);
    expect(at(3)).toBe(12.5);
    expect(at(5)).toBe(12.75);
  });

  it('puts a turn after a backward correction before the turn ahead of it', () => {
    const at = hoursByPosition([{ index: 1, timeDelta: 10 }, { index: 3, timeDelta: 1, clockOffset: -6 }, { index: 5, timeDelta: 1 }]);
    expect(at(3)).toBe(5);
    expect(at(3)).toBeLessThan(at(1));
    expect(at(5)).toBe(6);
  });

  it('charges the flat hour for a turn with no measurement', () => {
    const at = hoursByPosition([{ index: 1, timeDelta: 2 }, { index: 3 }, { index: 5, timeDelta: 1 }]);
    expect(at(3)).toBe(2 + FLAT_HOURS_PER_TURN);
    expect(at(5)).toBe(3 + FLAT_HOURS_PER_TURN);
  });

  it('places a position between turns on the turn that just closed', () => {
    const at = hoursByPosition(turns);
    expect(at(4)).toBe(8.5); // a note anchored after turn 2
    expect(at(0)).toBe(0); // before anything happened
  });

  it('is order-independent, so an unsorted history still accumulates chronologically', () => {
    expect(hoursByPosition([...turns].reverse())(5)).toBe(8.75);
  });
});

describe('clock text replies — spelled-out counts', () => {
  it('reads a count written in words', () => {
    expect(countHours('five minutes')).toBeCloseTo(5 / 60);
    expect(countHours('Three days')).toBe(72);
    expect(countHours('an hour')).toBe(1);
  });

  it('ignores a bare word with no unit — prose is not a measurement', () => {
    expect(countHours('a while')).toBeNull();
    expect(countHours('one')).toBeNull();
  });
});

describe('splitTurnHours', () => {
  it.each([
    [0, '0', 'hours'], [0.25, '15', 'minutes'], [1, '1', 'hours'], [1.5, '90', 'minutes'], [5, '5', 'hours'],
    [24, '1', 'days'], [76, '76', 'hours'], [168, '1', 'weeks'], [336, '2', 'weeks'], [1 / 7, String(1 / 7), 'hours'],
  ] as const)('shows %d hours as %s %s', (hours, amount, unit) => {
    expect(splitTurnHours(hours)).toEqual({ amount, unit });
  });
});

describe('joinTurnHours', () => {
  it.each([
    ['0', 'minutes', 0], ['15', 'minutes', 0.25], ['1.5', 'hours', 1.5], ['2', 'days', 48], ['1', 'weeks', 168],
  ] as const)('reads %s %s as %d hours', (amount, unit, hours) => {
    expect(joinTurnHours(amount, unit)).toBe(hours);
  });

  it.each([['', 'hours'], [' ', 'hours'], ['-1', 'hours'], ['abc', 'hours'], ['53', 'weeks']] as const)(
    'refuses %j %s', (amount, unit) => {
      expect(joinTurnHours(amount, unit)).toBeNull();
    },
  );

  it('round-trips every split', () => {
    for (const hours of [0, 0.25, 1, 1.5, 24, 76, 336, 1 / 7]) {
      const { amount, unit } = splitTurnHours(hours);
      expect(joinTurnHours(amount, unit)).toBeCloseTo(hours, 9);
    }
  });
});

describe('formatTimeLeft', () => {
  it('shows the two largest parts, rounded up to the minute', () => {
    expect(formatTimeLeft(4 / 3)).toBe('1 h 20 min');
    expect(formatTimeLeft(2)).toBe('2 h');
    expect(formatTimeLeft(51)).toBe('2 d 3 h');
    expect(formatTimeLeft(24.5)).toBe('1 d');
    expect(formatTimeLeft(0.001)).toBe('1 min');
  });
});

describe('clock edit targets', () => {
  // The clock opens at 08:00 on day 1; 10 elapsed hours read 18:00.
  it('finds the next start of each daypart strictly after the target', () => {
    const at = (elapsed: number) => clockReading(elapsed);
    expect(at(untilDaypart('night', 10))).toMatchObject({ day: 1, hour: 20, minute: 0 });
    expect(at(untilDaypart('dawn', 10))).toMatchObject({ day: 2, hour: 6, minute: 0 });
    expect(at(untilDaypart('morning', 10))).toMatchObject({ day: 2, hour: 8 });
    expect(at(untilDaypart('midday', 10))).toMatchObject({ day: 2, hour: 11 });
    expect(at(untilDaypart('afternoon', 10))).toMatchObject({ day: 2, hour: 13 });
    // Until the current daypart is its next start, a day on.
    expect(at(untilDaypart('evening', 10))).toMatchObject({ day: 2, hour: 17 });
  });

  it('steps a full day when the target already stands on the start, so "until" twice means two', () => {
    const once = untilDaypart('morning', 10);
    expect(clockReading(untilDaypart('morning', once))).toMatchObject({ day: 3, hour: 8 });
    expect(untilDaypart('morning', once) - once).toBe(24);
  });

  it('reads the minute the clock shows, so a sub-minute remainder does not count as before the start', () => {
    // 07:59:59.6 rounds to 08:00, which is morning already.
    expect(clockReading(untilDaypart('morning', -1 / 9000 + 24))).toMatchObject({ day: 3, hour: 8 });
  });

  it('turns a story minute back into elapsed hours, never before the opening', () => {
    expect(elapsedAtMinute(storyMinute(37.5))).toBe(37.5);
    expect(elapsedAtMinute(0)).toBe(0);
  });

  it('compares clock readings by story minute', () => {
    expect(sameStoryMinute(10, 10 + 1 / 200)).toBe(true);
    expect(sameStoryMinute(10, 10 + 1 / 60)).toBe(false);
  });

  it('caps a wait one year past the start of the entry it merges into', () => {
    expect(waitCeiling(10)).toBe(10 + MAX_TURN_HOURS);
    expect(waitCeiling(30, 10)).toBe(10 + MAX_TURN_HOURS);
  });

  it('turns a day and time into elapsed hours and back, clamped at the opening', () => {
    const elapsed = elapsedAtDayTime(3, 17, 25);
    expect(clockReading(elapsed)).toMatchObject({ day: 3, hour: 17, minute: 25 });
    // Day 1 opens at 08:00, so 05:00 that day is the opening.
    expect(elapsedAtDayTime(1, 5, 0)).toBe(0);
    expect(elapsedAtDayTime(1, 8, 0, { startHour: 6 })).toBe(2);
  });

  it('floors a correction at the opening and a year before the later of now and the merged entry', () => {
    expect(clockFloor(10)).toBe(0);
    expect(clockFloor(MAX_TURN_HOURS + 30)).toBe(30);
    expect(clockFloor(MAX_TURN_HOURS + 30, MAX_TURN_HOURS + 50)).toBe(50);
  });
});
