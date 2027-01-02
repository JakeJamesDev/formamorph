import type { LogoStops } from '@/lib/logoGradient';

/** `cine` is the first launch, with the "Welcome To…" line. `snap` is the short replay. */
export type IntroPace = 'cine' | 'snap';

/** The live theme, as `#rrggbb`. */
export interface IntroColors {
  background: string;
  card: string;
  foreground: string;
  stops: LogoStops;
  dark: boolean;
}

/** The overlay's parts a scene draws on. Its canvases go under or over the "Welcome To…" line. */
export interface IntroLayers {
  root: HTMLElement;
  under: HTMLElement;
  over: HTMLElement;
  kicker: HTMLElement;
  kickerText: HTMLElement;
  caret: HTMLElement;
  welcome: string;
}

/** One welcome animation. The overlay owns the wait, the clock, the colors and the end. */
export interface IntroScene {
  /** Milliseconds from the first frame to the menu. */
  readonly length: number;
  /** The scene paints the page itself, see-through where the menu shows. Without it, the overlay's backdrop stays under it. */
  readonly paintsPage: boolean;
  resize(width: number, height: number): void;
  draw(ms: number, colors: IntroColors): void;
  /** The finished word, for reduced motion. */
  drawStill(colors: IntroColors): void;
  /** Removes what the scene added to the layers. */
  dispose(): void;
}

/** The overlay's opacity ceiling. Below 1, the menu underneath rasterizes while covered, not all at once when it shows. */
export const NEVER_OPAQUE = 0.999;

/** Adds a canvas that fills its layer. */
export function addCanvas(layer: HTMLElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.className = 'absolute inset-0 h-full w-full';
  layer.append(canvas);
  return canvas;
}
