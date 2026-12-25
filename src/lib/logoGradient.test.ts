import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEME_COLORS } from '@/contexts/settingsDefaults';
import { hslTripleToHex } from './hslColor';
import { LOGO_STOPS, logoStops, type LogoThemeTokens } from './logoGradient';
import { hexToOklch } from './oklab';
import { colorLuminance } from './posterStyle';

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const blocks = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
  selectors: selector.trim().split(/\s*,\s*/),
  vars: Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()])) as Record<string, string>,
}));
const varsOf = (selector: string): Record<string, string> =>
  Object.assign({}, ...blocks.filter((block) => block.selectors.includes(selector)).map((block) => block.vars));

/** Each theme's own tokens from index.css, in both modes. */
const cases = (['dark', 'light'] as const).flatMap((mode) => THEME_COLORS.map(({ value: theme }) => {
  const vars = { ...varsOf(mode === 'light' ? ':root' : '.dark'), ...varsOf(`.${mode}[data-theme="${theme}"]`) };
  const tokens: LogoThemeTokens = { dialogue: vars.dialogue, background: vars.background, card: vars.card };
  return { theme, mode, tokens, stops: logoStops(theme, mode, tokens) };
}));

const contrast = (a: string, b: string) => {
  const [hi, lo] = [colorLuminance(a), colorLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const lch = (hex: string) => hexToOklch(hex)!;
/** Degrees from hue `a` to hue `b`, -180 to 180. */
const between = (a: number, b: number) => ((b - a + 540) % 360) - 180;

describe('logoStops', () => {
  it('keeps the logo colors on the default theme', () => {
    const graphite = cases.filter(({ theme }) => theme === 'graphite');
    expect(graphite.map(({ stops }) => stops)).toEqual([LOGO_STOPS.dark, LOGO_STOPS.light]);
  });

  it('reads on every theme: 3:1 on its surfaces, 4.5:1 on High Contrast', () => {
    const low = cases.flatMap(({ theme, mode, tokens, stops }) => stops.flatMap((stop) => [tokens.background, tokens.card]
      .map((surface) => contrast(stop, hslTripleToHex(surface)))
      .filter((ratio) => ratio < (theme === 'highcontrast' ? 4.5 : 3))
      .map((ratio) => `${mode}/${theme} ${stop} ${ratio.toFixed(2)}`)));
    expect(low).toEqual([]);
  });

  it('puts the middle stop on the theme hue and keeps the logo spread around it', () => {
    const colored = cases.filter(({ theme }) => theme !== 'graphite' && theme !== 'monochrome');
    expect(colored).toHaveLength(12);
    for (const { theme, mode, tokens, stops } of colored) {
      const [first, middle, last] = stops.map((stop) => lch(stop).h);
      const logo = LOGO_STOPS[mode].map((stop) => lch(stop).h);
      const off = [
        between(lch(hslTripleToHex(tokens.dialogue)).h, middle),
        between(logo[0], logo[1]) - between(first, middle),
        between(logo[1], logo[2]) - between(middle, last),
      ];
      expect(Math.max(...off.map(Math.abs)), `${mode}/${theme}`).toBeLessThan(3);
    }
  });

  it('is gray on Monochrome', () => {
    const chroma = cases.filter(({ theme }) => theme === 'monochrome').flatMap(({ stops }) => stops.map((stop) => lch(stop).c));
    expect(chroma).toHaveLength(6);
    expect(Math.max(...chroma)).toBeLessThan(0.002);
  });

  it('lightens a dark-mode stop until it reads on a mid-tone surface', () => {
    const surface = '266 40% 45%';
    const onDark = logoStops('purple', 'dark', { dialogue: '266 65% 78%', background: '266 42% 6%', card: '266 35% 10%' });
    const onMid = logoStops('purple', 'dark', { dialogue: '266 65% 78%', background: surface, card: surface });
    expect(contrast(onDark[0], hslTripleToHex(surface))).toBeLessThan(3);
    expect(contrast(onMid[0], hslTripleToHex(surface))).toBeGreaterThanOrEqual(3);
    expect(lch(onMid[0]).l).toBeGreaterThan(lch(onDark[0]).l);
  });

  it('falls back to the logo colors until the stylesheet applies', () => {
    expect(logoStops('forest', 'light', { dialogue: '', background: '', card: '' })).toEqual(LOGO_STOPS.light);
  });
});
