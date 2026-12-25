import { clamp01, lerp } from './easing';
import type { IntroColors } from './introScene';

/** Red, green and blue, 0 to 1. */
export type Rgb = [number, number, number];

export const WHITE: Rgb = [1, 1, 1];
/** The violet-black that shades every drawn thing. */
export const NIGHT: Rgb = [0.09, 0.07, 0.15];

export const rgbOf = (hex: string): Rgb => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
export const mix = (a: Rgb, b: Rgb, u: number): Rgb => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
export const css = (color: Rgb, alpha = 1) => `rgba(${color.map((v) => Math.round(clamp01(v) * 255)).join(',')},${alpha})`;

/** The theme as the shaders take it. */
export interface InkColors { edge: Rgb; center: Rgb; forma: Rgb; stops: [Rgb, Rgb, Rgb]; dark: boolean }

/** Converts the theme for the shaders, once per change. */
export function createInkColors(): (colors: IntroColors) => InkColors {
  let seen: IntroColors | null = null, ink: InkColors;
  return (colors) => {
    if (colors !== seen) {
      seen = colors;
      const { background, card, foreground, stops, dark } = colors;
      ink = { edge: rgbOf(background), center: rgbOf(card), forma: rgbOf(foreground), stops: [rgbOf(stops[0]), rgbOf(stops[1]), rgbOf(stops[2])], dark };
    }
    return ink;
  };
}
