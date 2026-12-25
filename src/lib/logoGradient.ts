import { DEFAULT_THEME_COLOR, type ThemeColor } from '@/contexts/settingsDefaults';
import { hslTripleToHex, parseHslTriple } from '@/lib/hslColor';
import { hexToOklch, oklchToHex } from '@/lib/oklab';
import { colorLuminance } from '@/lib/posterStyle';

export type LogoStops = readonly [string, string, string];

/** The logo gradient's violet, pink and rose, the same stops as `--fm-g1..3` in `hosting/site-header.css`. */
export const LOGO_STOPS: Record<'light' | 'dark', LogoStops> = {
  dark: ['#a78bfa', '#f0abfc', '#fb7185'],
  light: ['#7c3aed', '#c026d3', '#e11d48'],
};

/** Chroma under this is a gray, whose hue means nothing. */
const GRAY_CHROMA = 0.01;
/** WCAG's floors for large text: AA, and AAA for the High Contrast theme. */
const CONTRAST_FLOOR = 3;
const HIGH_CONTRAST_FLOOR = 4.5;
const LIGHTNESS_STEP = 0.01;

/** The WCAG contrast ratio of two `#rrggbb` colors. */
const contrast = (a: string, b: string) => {
  const [x, y] = [colorLuminance(a), colorLuminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** The theme tokens the gradient reads, as the CSS variables' HSL triples. */
export interface LogoThemeTokens {
  dialogue: string;
  background: string;
  card: string;
}

/**
 * The logo gradient for a theme. The default theme wears the logo's own colors. Every other theme turns all three
 * hues by one angle, so the middle stop lands on the theme's `--dialogue` hue, and a gray theme gets grays. A stop
 * too close to the theme's surfaces moves away from them in lightness until it reads.
 */
export function logoStops(theme: ThemeColor, mode: 'light' | 'dark', tokens: LogoThemeTokens): LogoStops {
  const logo = LOGO_STOPS[mode];
  // A token is empty until the stylesheet applies.
  const loaded = [tokens.dialogue, tokens.background, tokens.card].every(parseHslTriple);
  if (theme === DEFAULT_THEME_COLOR || !loaded) return logo;
  const target = hexToOklch(hslTripleToHex(tokens.dialogue));
  const middle = hexToOklch(logo[1]);
  if (!target || !middle) return logo;

  const surfaces = [tokens.background, tokens.card].map(hslTripleToHex);
  const floor = theme === 'highcontrast' ? HIGH_CONTRAST_FLOOR : CONTRAST_FLOOR;
  const step = mode === 'dark' ? LIGHTNESS_STEP : -LIGHTNESS_STEP;
  const turn = (hex: string) => {
    const from = hexToOklch(hex);
    if (!from) return hex;
    const color = { l: from.l, c: target.c < GRAY_CHROMA ? 0 : from.c, h: from.h + target.h - middle.h };
    while (color.l > 0 && color.l < 1 && surfaces.some((s) => contrast(oklchToHex(color), s) < floor)) color.l += step;
    return oklchToHex(color);
  };
  return [turn(logo[0]), turn(logo[1]), turn(logo[2])];
}
