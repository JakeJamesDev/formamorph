import type { InkColors } from '../color';
import { fitCanvas } from '../gl';
import type { Lettering } from './lettering';

/** The page's width in glyph units at the size the word is fitted for. */
const FIT_WIDTH = 1448;
const FIT_HEIGHT = 380;

/** One moment of the page, in glyph units around the word's middle. */
export interface PageMoment {
  time: number;
  /** Pen time written so far. */
  written: number;
  stage: 0 | 1 | 2;
  /** Radius of the growing pool. */
  flood: number;
  /** Height of the draining pool. */
  thick: number;
  pool: [number, number];
  pourWay: number;
  /** Radius of the hole that shows the menu. */
  open: number;
  drops: [x: number, y: number, radius: number][];
}

/** The page under the quill: the word as the pen writes it, and the ink that floods it. */
export abstract class InkStage {
  /** Half the page the screen shows, in glyph units. */
  half: [number, number] = [1, 1];
  /** CSS pixels per glyph unit. */
  scale = 1;
  /** Canvas pixels per CSS pixel. */
  ratio = 1;

  constructor(protected readonly canvas: HTMLCanvasElement, protected readonly word: Lettering) {}

  abstract resize(width: number, height: number): void;

  /** Sizes the canvas, and fits the word to the screen. */
  protected fit(width: number, height: number, mostPixels?: number) {
    this.ratio = fitCanvas(this.canvas, width, height, mostPixels);
    this.scale = Math.min(Math.min(width * 0.9, 1200) / FIT_WIDTH, (height * 0.5) / FIT_HEIGHT);
    this.half = [width / 2 / this.scale, height / 2 / this.scale];
  }

  abstract draw(moment: PageMoment, colors: InkColors): void;

  /** Does the first frame's slow work before the animation. */
  warmUp(_moment: PageMoment) {}

  dispose() {}
}
