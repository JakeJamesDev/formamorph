import { describe, expect, it } from 'vitest';
import {
  absoluteLabel, clockLabel, formatAbsolute, formatClock, formatRelative, formatStampPlain, formatStoryTime,
  relativeLabel, stampPlainLabel, storyTimeLabel, type ClockStyle,
} from './gameClock';

/** Elapsed hours across every daypart, both halves of a 12-hour clock and a day change. */
const TIMES = [0, 0.25, 3, 4, 5, 9, 11, 13, 15.5, 16, 40];

describe('the screen times equal the fixed English a prompt reads', () => {
  it.each(['daypart', '24h', '12h'] as ClockStyle[])('in the %s style', (style) => {
    for (const elapsed of TIMES) {
      for (const withDay of [true, false]) {
        expect(storyTimeLabel(elapsed, undefined, style, withDay)).toBe(formatStoryTime(elapsed, undefined, style, withDay));
      }
    }
  });

  it('in the absolute stamp and the clock', () => {
    for (const elapsed of TIMES) {
      expect(absoluteLabel(elapsed)).toBe(formatAbsolute(elapsed));
      expect(clockLabel(elapsed)).toBe(formatClock(elapsed));
    }
  });

  it('in every relative phrase', () => {
    // Day gaps 0 (both phrases), 1 to 6, a week, several weeks and several months.
    const gaps = [0.5, 2, 24, 48, 72, 96, 120, 144, 24 * 10, 24 * 30, 24 * 200];
    for (const gap of gaps) {
      expect(relativeLabel(0, gap)).toBe(formatRelative(0, gap));
      expect(stampPlainLabel(0, gap)).toBe(formatStampPlain(0, gap));
    }
  });
});
