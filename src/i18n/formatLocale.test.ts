import { afterEach, describe, expect, it, vi } from 'vitest';
import { i18n } from './instance';
import { deviceRegion, formatDate, formatList, formatListParts, formatLocale, formatNumber, pinFormatLocale, setDeviceRegionForTests } from './formatLocale';
import { TEST_LANGUAGE } from '@/test/testLanguage';

// 4 December 2026, 15:30 UTC.
const DAY = Date.UTC(2026, 11, 4, 15, 30);
const UTC = { timeZone: 'UTC' } as const;
const NBSP = ' ';

const shown = () => ({
  medium: formatDate(DAY, { dateStyle: 'medium', ...UTC }),
  short: formatDate(DAY, { dateStyle: 'short', ...UTC }),
  number: formatNumber(1234.5),
});

describe('the format locale', () => {
  it('gives English words in US patterns on a US device', () => {
    setDeviceRegionForTests('en-US');
    expect(shown()).toEqual({ medium: 'Dec 4, 2026', short: '12/4/26', number: '1,234.5' });
  });

  it('gives an English UI the date order and separators of a region that pairs with English', () => {
    setDeviceRegionForTests('de-DE');
    expect(formatLocale()).toBe('en-DE');
    expect(shown()).toEqual({ medium: '4 Dec 2026', short: '04/12/2026', number: '1.234,5' });
  });

  it("gives a language its own patterns where the region does not pair with it", async () => {
    await i18n.changeLanguage('fr');
    setDeviceRegionForTests('ja-JP');
    expect(formatLocale()).toBe('fr');
    expect(shown()).toEqual({ medium: '4 déc. 2026', short: '04/12/2026', number: `1${NBSP}234,5` });
  });

  it('falls back to English patterns for a language the platform does not know', async () => {
    await i18n.changeLanguage(TEST_LANGUAGE);
    setDeviceRegionForTests('en-US');
    expect(formatLocale()).toBe('en');
  });

  it("joins three items with the UI Language's conjunction", async () => {
    setDeviceRegionForTests('en-US');
    expect(formatList(['red', 'green', 'blue'])).toBe('red, green, and blue');
    await i18n.changeLanguage('de');
    setDeviceRegionForTests('de-DE');
    expect(formatList(['rot', 'grün', 'blau'])).toBe('rot, grün und blau');
    expect(formatList(['rot', 'grün', 'blau'], 'disjunction')).toBe('rot, grün oder blau');
  });

  it('joins items of any kind in order, with the words the text list puts between them', async () => {
    const nodes = [{ n: 'red' }, { n: 'green' }, { n: 'blue' }];
    setDeviceRegionForTests('en-US');
    expect(formatListParts(nodes)).toEqual([nodes[0], ', ', nodes[1], ', and ', nodes[2]]);
    expect(formatListParts(nodes.slice(0, 2))).toEqual([nodes[0], ' and ', nodes[1]]);
    await i18n.changeLanguage('de');
    setDeviceRegionForTests('de-DE');
    expect(formatListParts(nodes, 'disjunction')).toEqual([nodes[0], ', ', nodes[1], ' oder ', nodes[2]]);
  });

  it("holds a worker to the locale the page sent, over the worker's own device read", () => {
    setDeviceRegionForTests('en-US');
    pinFormatLocale('en-DE');
    try {
      expect(formatNumber(1234.5)).toBe('1.234,5');
    } finally {
      pinFormatLocale(undefined);
    }
    expect(formatNumber(1234.5)).toBe('1,234.5');
  });

  it('formats in a fixed locale when one is passed, whatever the device', () => {
    setDeviceRegionForTests('de-DE');
    expect(formatNumber(1234.5, {}, 'en-US')).toBe('1,234.5');
    expect(formatList(['a', 'b', 'c'], 'disjunction', 'en-US')).toBe('a, b, or c');
  });

  it('shows every decimal of a number, and rounds only where the caller asks', () => {
    setDeviceRegionForTests('en-US');
    expect(formatNumber(0.12345)).toBe('0.12345');
    expect(formatNumber(1234.56789)).toBe('1,234.56789');
    expect(formatNumber(0.12345, { maximumFractionDigits: 1 })).toBe('0.1');
  });

  it('gives a date it cannot read as text, without a throw', () => {
    expect(formatDate(new Date('not a date'))).toBe('Invalid Date');
    expect(formatDate(NaN)).toBe('Invalid Date');
  });
});

describe('the device region', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const device = (languages: string[], regionLocale?: string) => {
    setDeviceRegionForTests(undefined);
    vi.stubGlobal('navigator', { languages, language: languages[0] });
    vi.stubGlobal('window', regionLocale === undefined ? {} : { formamorphDesktop: { regionLocale } });
  };

  it("comes from the device's first language tag", () => {
    device(['fr-CA', 'en-US']);
    expect(deviceRegion()).toBe('CA');
  });

  it("comes from the desktop shell's regional-format locale before the language list", () => {
    device(['en-US'], 'en-GB');
    expect(deviceRegion()).toBe('GB');
  });

  it('falls back to the first language tag when the shell does not know the region', () => {
    device(['de-AT'], '');
    expect(deviceRegion()).toBe('AT');
  });

  it('is none when the first tag names no region', () => {
    device(['en', 'en-GB']);
    expect(deviceRegion()).toBeUndefined();
  });
});
