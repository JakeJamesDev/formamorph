import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseLocalDate, seasonFor } from './seasonSchedule';

const local = (month: number, day: number) => new Date(2026, month - 1, day, 23, 59);

describe('seasonFor', () => {
  it('gives no season on November 30', () => {
    expect(seasonFor(local(11, 30))).toBeNull();
  });

  it('starts Christmas on December 1 at a twenty-fifth of full depth', () => {
    expect(seasonFor(local(12, 1))).toEqual({ season: 'christmas', depth: 1 / 25, presents: false });
  });

  it('gives eighteen twenty-fifths on December 18', () => {
    expect(seasonFor(local(12, 18))).toEqual({ season: 'christmas', depth: 18 / 25, presents: false });
  });

  it('gives full depth and presents on December 25', () => {
    expect(seasonFor(local(12, 25))).toEqual({ season: 'christmas', depth: 1, presents: true });
  });

  it('keeps full depth without presents on December 26', () => {
    expect(seasonFor(local(12, 26))).toEqual({ season: 'christmas', depth: 1, presents: false });
  });

  it('ends Christmas on December 30', () => {
    expect(seasonFor(local(12, 30))).toEqual({ season: 'christmas', depth: 1, presents: false });
  });

  it('gives New Year on December 31 with the next year and the eve flag', () => {
    expect(seasonFor(new Date(2026, 11, 31, 0, 0))).toEqual({ season: 'newYear', year: 2027, eve: true });
    expect(seasonFor(local(12, 31))).toEqual({ season: 'newYear', year: 2027, eve: true });
  });

  it('gives New Year on January 1 with the current year and no eve flag', () => {
    expect(seasonFor(new Date(2027, 0, 1, 0, 0))).toEqual({ season: 'newYear', year: 2027, eve: false });
    expect(seasonFor(new Date(2027, 0, 1, 23, 59))).toEqual({ season: 'newYear', year: 2027, eve: false });
  });

  it('gives no season on January 2', () => {
    expect(seasonFor(new Date(2027, 0, 2, 0, 0))).toBeNull();
  });
});

describe('parseLocalDate', () => {
  // A zone west of UTC, where UTC midnight is still the day before.
  const zone = process.env.TZ;
  beforeAll(() => { process.env.TZ = 'America/Los_Angeles'; });
  afterAll(() => { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone; });

  it('reads the day as a local calendar day, not UTC midnight', () => {
    const date = parseLocalDate('2026-12-01');
    expect([date?.getFullYear(), date?.getMonth(), date?.getDate()]).toEqual([2026, 11, 1]);
    expect(seasonFor(date as Date)).toMatchObject({ season: 'christmas', depth: 1 / 25 });
  });

  it('starts a day with no time at local noon', () => {
    expect(parseLocalDate('2026-12-31')).toEqual(new Date(2026, 11, 31, 12, 0, 0));
  });

  it('reads a local time of day, with or without seconds', () => {
    expect(parseLocalDate('2026-12-31T23:58:55')).toEqual(new Date(2026, 11, 31, 23, 58, 55));
    expect(parseLocalDate('2027-01-01T00:00')).toEqual(new Date(2027, 0, 1, 0, 0, 0));
  });

  it('refuses text that is not a real YYYY-MM-DD day or a real time of day', () => {
    for (const value of [
      '', 'december', '2026-12-1', '2026-02-30', '2026-13-01', '2026-12-01T', '2026-12-01T7:00',
      '2026-12-01T24:00', '2026-12-01T23:60', '2026-12-01T23:59:60', '2026-12-01 23:59',
    ]) {
      expect(parseLocalDate(value)).toBeNull();
    }
  });
});
