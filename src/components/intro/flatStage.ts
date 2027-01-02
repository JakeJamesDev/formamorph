import { css, type InkColors, type Rgb } from './color';
import { clamp01, lerp, smooth, span } from './easing';
import { addCanvas } from './introScene';

/** The most pixels a scene fills without a graphics card: a 1080p screen. */
export const FLAT_PIXELS = 2_100_000;

/** Opens the stage that needs a graphics card, or the flat one when the device has none. Throws when neither can draw. */
export function openStage<T>(layer: HTMLElement, flat: boolean, onCard: (canvas: HTMLCanvasElement) => T, offCard: (canvas: HTMLCanvasElement) => T): { canvas: HTMLCanvasElement; stage: T } {
  const open = (make: (canvas: HTMLCanvasElement) => T) => {
    const canvas = addCanvas(layer);
    try {
      return { canvas, stage: make(canvas) };
    } catch (error) {
      canvas.remove();
      throw error;
    }
  };
  if (flat) return open(offCard);
  try {
    return open(onCard);
  } catch {
    return open(offCard);
  }
}

export function pen(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = canvas.getContext('2d');
  if (!g) throw new Error('No 2D canvas');
  return g;
}

/** A canvas off the screen. */
export function scratch(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  return pen(canvas);
}

/** GLSL's `smoothstep`. */
export const smoothstep = (from: number, to: number, v: number) => smooth(span(v, from, to));

/** Paints the overlay's own backdrop, so the page takes its place unseen. */
export function paintPage(g: CanvasRenderingContext2D, { center, edge }: InkColors) {
  const { width, height } = g.canvas, light = g.createRadialGradient(width / 2, height / 2, height * 0.1, width / 2, height / 2, height * 0.95);
  light.addColorStop(0, css(center));
  light.addColorStop(1, css(edge));
  g.fillStyle = light;
  g.fillRect(0, 0, width, height);
}

/** Where the logo gradient's middle color sits. */
export const MIDDLE_STOP = 0.55;

/** Writes the logo gradient's color at `u` into a picture, times `strength` plus `glow`. */
export function putGradient(picture: Uint8ClampedArray, at: number, stops: readonly [Rgb, Rgb, Rgb], u: number, strength = 1, glow = 0) {
  const first = u < MIDDLE_STOP, from = stops[first ? 0 : 1], to = stops[first ? 1 : 2];
  const along = clamp01(first ? u / MIDDLE_STOP : (u - MIDDLE_STOP) / (1 - MIDDLE_STOP));
  for (let i = 0; i < 3; i++) picture[at + i] = (lerp(from[i], to[i], along) * strength + glow) * 255;
  picture[at + 3] = 255;
}
