import { describe, expect, it } from 'vitest';
import { countdown, secondsToMidnight, stillCountdown } from './newYearCountdown';

const MIDNIGHT = new Date(2027, 0, 1).getTime();
/** Local time `seconds` before the midnight that starts 2027. */
const before = (seconds: number) => new Date(MIDNIGHT - seconds * 1000);
const noonDec31 = new Date(2026, 11, 31, 12);
const noonJan1 = new Date(2027, 0, 1, 12);

describe('countdown: the sign and the ball', () => {
  it('shows the old year with the ball at rest at noon on December 31', () => {
    expect(countdown(noonDec31, null)).toMatchObject({ text: '2026', drop: 0 });
  });

  it('still shows the old year 61 s before midnight', () => {
    expect(countdown(before(61), null)).toMatchObject({ text: '2026', drop: 0 });
  });

  it('starts counting at 60 s before midnight, with the ball still at rest', () => {
    expect(countdown(before(60), null)).toMatchObject({ text: '60', drop: 0 });
  });

  it('rounds the seconds up and drops the ball evenly', () => {
    const { text, drop } = countdown(before(59.5), null);
    expect(text).toBe('60');
    expect(drop).toBeCloseTo(0.5 / 60, 10);
  });

  it('shows one second as two numerals 1 s before midnight', () => {
    const { text, drop } = countdown(before(1), null);
    expect(text).toBe('01');
    expect(drop).toBeCloseTo(59 / 60, 10);
  });

  it('still shows 01 at 0.1 s before midnight, with the ball almost down', () => {
    const { text, drop } = countdown(before(0.1), null);
    expect(text).toBe('01');
    expect(drop).toBeCloseTo(59.9 / 60, 10);
  });

  it('shows the new year with the ball on the sign at midnight', () => {
    expect(countdown(new Date(MIDNIGHT), 2026)).toMatchObject({ text: '2027', drop: 1 });
  });

  it('shows the new year with the ball on the sign at noon on January 1', () => {
    expect(countdown(noonJan1, 2026)).toMatchObject({ text: '2027', drop: 1 });
  });
});

describe('countdown: the show', () => {
  it('starts on January 1 with no record', () => {
    expect(countdown(noonJan1, null).show).toBe(true);
  });

  it('starts on January 1 with last year\'s record', () => {
    expect(countdown(noonJan1, 2026).show).toBe(true);
  });

  it('starts at midnight itself', () => {
    expect(countdown(new Date(MIDNIGHT), 2026).show).toBe(true);
  });

  it('does not start on January 1 with this year\'s record', () => {
    expect(countdown(noonJan1, 2027).show).toBe(false);
  });

  it('does not start at any time on December 31', () => {
    for (const time of [new Date(2026, 11, 31, 0, 0), noonDec31, before(30), before(0.1)]) {
      expect(countdown(time, null).show).toBe(false);
    }
  });

  it('does not start on January 2', () => {
    expect(countdown(new Date(2027, 0, 2, 12), null).show).toBe(false);
  });
});

describe('stillCountdown', () => {
  it('shows the old year with the ball at rest all through December 31, the last minute included', () => {
    for (const time of [noonDec31, before(30), before(0.1)]) expect(stillCountdown(time)).toMatchObject({ text: '2026', drop: 0, show: false });
  });

  it('shows the new year with the ball on the sign from midnight, and never starts the show', () => {
    for (const time of [new Date(MIDNIGHT), noonJan1]) expect(stillCountdown(time)).toMatchObject({ text: '2027', drop: 1, show: false });
  });
});

describe('secondsToMidnight', () => {
  it('counts to the midnight that ends December 31', () => {
    expect(secondsToMidnight(before(90))).toBeCloseTo(90, 6);
  });

  it('is null from midnight on, and before December 31', () => {
    expect(secondsToMidnight(new Date(MIDNIGHT))).toBeNull();
    expect(secondsToMidnight(new Date(2026, 11, 30, 23, 59, 59))).toBeNull();
  });
});
