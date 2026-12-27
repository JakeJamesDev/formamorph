import type { InkColors } from '../color';
import type { Shapes } from './shapes';

/** Numbers per shape: middle, size, turn, cell, swell, form, gradient, its change, and where the text color ends. */
export const PIECE = 11;
const MOST_SHAPES = 400;
/** Past any shape's edge, so it takes one color. */
export const FAR = 1e4;

/** One moment of the page around the liquid, in page units around the word's middle. */
export interface PageMoment {
  time: number;
  /** How far shapes reach for each other. */
  melt: number;
  /** How far the outline wanders. */
  wobble: number;
  /** 1 shows the menu everywhere outside the liquid. */
  clear: number;
  /** The body's shadow on the ground. */
  floor: { y: number; width: number; dark: number };
  /** Colors the whole liquid as one body. Without it, each shape brings its own color. */
  body: { y: number; size: number; amount: number; reach: number; sort: number; split: number; span: number } | null;
}

/** Draws drops, letters and forms as one liquid. */
export abstract class LiquidStage {
  /** Half the page the screen shows, in page units. */
  half: [number, number] = [1, 1];
  /** CSS pixels per page unit. */
  scale = 1;

  /** The shapes added since the last draw. */
  protected readonly data = new Float32Array(PIECE * MOST_SHAPES);
  protected count = 0;

  constructor(protected readonly canvas: HTMLCanvasElement, protected readonly shapes: Shapes) {}

  abstract resize(width: number, height: number): void;

  /** Fits the word to the screen. */
  protected fit(width: number, height: number) {
    this.scale = Math.min(Math.min(width * 0.9, 1300) / this.shapes.wordWidth, (height * 0.42) / 260);
    this.half = [width / 2 / this.scale, height / 2 / this.scale];
  }

  private put(...piece: number[]) {
    if (this.count < MOST_SHAPES) this.data.set(piece, this.count++ * PIECE);
  }

  /**
   * Adds a drop of radius `r`, `long` times as long along `turn` and as much thinner across it. It takes the gradient
   * at `u`, which changes by `step` per unit, and the text color left of `split`.
   */
  drop(x: number, y: number, r: number, long: number, turn: number, u: number, step: number, split: number) {
    if (r > 0.3) this.put(x, y, r * long, r / long, turn, -1, 0, 1, u, step, split);
  }

  /** The `split` of a drop in one color. */
  static readonly plain = (colored: boolean) => (colored ? -FAR : FAR);

  /** Adds letter `i`, moved down by `y` and swollen by `grow` units. */
  letter(i: number, y: number, sx: number, sy: number, turn: number, grow: number) {
    const { letters, shade, shadeStep } = this.shapes, { cell, x, colored } = letters[i];
    this.put(x, y, sx, sy, turn, cell, grow, 1, shade(x), shadeStep, LiquidStage.plain(colored));
  }

  /** Adds a form in the middle. It is a ball at `formed` 0. */
  form(cell: number, y: number, sx: number, sy: number, formed: number) {
    this.put(0, y, sx, sy, 0, cell, 0, formed, 0, 0, FAR);
  }

  /** Draws the shapes added since the last call. */
  abstract draw(moment: PageMoment, colors: InkColors): void;

  /** Does the first frame's slow work before the animation. */
  warmUp() {}

  dispose() {}
}
