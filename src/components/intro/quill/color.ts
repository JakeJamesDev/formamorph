import { clamp01, lerp } from '../easing';

/** Red, green and blue, 0 to 1. */
export type Rgb = [number, number, number];

export const WHITE: Rgb = [1, 1, 1];
/** The violet-black that shades every drawn thing. */
export const NIGHT: Rgb = [0.09, 0.07, 0.15];

export const rgbOf = (hex: string): Rgb => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
export const mix = (a: Rgb, b: Rgb, u: number): Rgb => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
export const css = (color: Rgb, alpha = 1) => `rgba(${color.map((v) => Math.round(clamp01(v) * 255)).join(',')},${alpha})`;
