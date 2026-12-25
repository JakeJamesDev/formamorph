import { hslTripleToHex, parseHslTriple } from '@/lib/hslColor';
import { LOGO_STOPS, logoStops } from '@/lib/logoGradient';
import { readRootMode, readRootTheme } from '@/lib/useRootSnapshot';
import type { IntroColors } from './introScene';

/** Reads the live theme. The answer is the same object until a color changes, so a caller can compare it. */
export function createColorReader(): () => IntroColors {
  let key = '';
  let colors: IntroColors = { background: '#0b0a09', card: '#141210', foreground: '#f5f5f5', stops: LOGO_STOPS.dark, dark: true };
  return () => {
    const style = getComputedStyle(document.documentElement);
    const triple = (name: string) => style.getPropertyValue(name).trim();
    const theme = readRootTheme(), mode = readRootMode();
    const tokens = { dialogue: triple('--dialogue'), background: triple('--background'), card: triple('--card') };
    const foreground = triple('--foreground');
    const now = [theme, mode, tokens.dialogue, tokens.background, tokens.card, foreground].join();
    if (now === key) return colors;
    key = now;
    // A token is empty until the stylesheet applies.
    const hex = (value: string, fallback: string) => (parseHslTriple(value) ? hslTripleToHex(value) : fallback);
    colors = {
      background: hex(tokens.background, colors.background),
      card: hex(tokens.card, colors.card),
      foreground: hex(foreground, colors.foreground),
      stops: logoStops(theme, mode, tokens),
      dark: mode === 'dark',
    };
    return colors;
  };
}
