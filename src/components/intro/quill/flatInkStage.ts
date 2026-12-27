import { css, type InkColors } from '../color';
import { ContourGrid } from '../contour';
import { distanceField } from '../distanceField';
import { FLAT_PIXELS, MIDDLE_STOP, paintPage, pen, putGradient, scratch, smoothstep } from '../flatStage';
import { layeredNoise, noise } from '../noise';
import { InkStage, type PageMoment } from './inkStage';
import type { Lettering, PenSample } from './lettering';

/** Page units between two nodes of the pool's grid. */
const STEP = 7;
/** The pool's colors are soft, so they use every third node. */
const COARSE = 3;
/** How near two shapes melt together. */
const MELT = 34;
/** The pool's light edge: widths of the lines that build it up, and their share of the light. */
const RIM = [[30, 0.25], [26, 0.25], [22, 0.3], [18, 0.2]];
/** The glow around the hole, built up the same way. */
const GLOW = [[120, 0.06], [100, 0.06], [84, 0.06], [70, 0.06], [58, 0.13], [47, 0.13], [37, 0.13], [28, 0.24], [20, 0.24], [13, 0.24], [7, 0.24], [3, 0.24]];
/** The paper's fibers repeat after this many pixels. */
const TILE = 256;

const wobble = (x: number, y: number, scale: number, seed: number) =>
  noise(x * scale + seed, y * scale + seed) * 0.65 + noise(x * scale * 2.1 + seed * 1.7, y * scale * 2.1 + seed * 1.7) * 0.35 - 0.5;

/** Part of a stroke, written from `a.t` to `b.t`. */
interface Piece { a: PenSample; b: PenSample; colored: boolean }

/** Draws the page without a graphics card. The pool and the hole are outlines of a coarse grid, so their edges stay sharp. */
export class FlatInkStage extends InkStage {
  private readonly g: CanvasRenderingContext2D;
  private readonly pieces: Piece[];
  private grid = new ContourGrid([1, 1], STEP);
  private field = new Float32Array(0);
  /** Each node's distance to the finished word, which the draining pool follows. */
  private wordField: Float32Array = this.field;
  private paper = scratch(1, 1);
  /** The ink of "Forma", and of "morph" in the text color. */
  private forma = this.paper;
  private morph = this.paper;
  /** The finished word cut out of the paper, and "morph" in the gradient. */
  private bare = this.paper;
  private lit = this.paper;
  private tones = this.paper;
  private seen: InkColors | null = null;
  /** Pen time the ink canvases hold. */
  private written = 0;

  constructor(canvas: HTMLCanvasElement, word: Lettering) {
    super(canvas, word);
    this.g = pen(canvas);
    this.pieces = word.strokes.flatMap(({ samples, colored }) => samples.slice(1).map((b, i) => ({ a: samples[i], b, colored })));
  }

  resize(width: number, height: number) {
    this.fit(width, height, FLAT_PIXELS);
    [this.paper, this.forma, this.morph, this.bare, this.lit] = Array.from({ length: 5 }, () => scratch(this.canvas.width, this.canvas.height));
    this.seen = null;
    this.grid = new ContourGrid(this.half, STEP);
    this.field = new Float32Array(this.grid.size);
    this.wordField = this.measureWord();
    this.tones = scratch(Math.ceil(this.grid.wide / COARSE), Math.ceil(this.grid.high / COARSE));
  }

  draw(moment: PageMoment, colors: InkColors) {
    const { g } = this, { stage } = moment;
    if (colors !== this.seen) this.recolor(colors);
    this.write(moment.written, colors);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'copy';
    g.drawImage(this.paper.canvas, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.drawImage(this.forma.canvas, 0, 0);
    g.drawImage((stage === 2 ? this.lit : this.morph).canvas, 0, 0);
    if (stage > 0 && (stage === 1 ? this.measureFlood(moment) : this.measureDrain(moment))) this.drawPool(moment, colors);
    if (moment.open > 0) this.drawHole(moment.open, colors);
  }

  private toPageUnits(g: CanvasRenderingContext2D) {
    const k = this.scale * this.ratio;
    g.setTransform(k, 0, 0, k, this.canvas.width / 2, this.canvas.height / 2);
  }

  /** Measures at twice the grid's detail. */
  private measureWord(): Float32Array {
    const { wide, high, left, top, size } = this.grid, raster = scratch(wide * 2, high * 2), k = 2 / STEP;
    raster.setTransform(k, 0, 0, k, -left * k, -top * k);
    raster.strokeStyle = '#000';
    for (const piece of this.pieces) strokePiece(raster, piece, this.word.end, 4);
    const pixels = raster.getImageData(0, 0, wide * 2, high * 2).data;
    const distances = distanceField((cell) => pixels[cell * 4 + 3] > 127, wide * 2, high * 2);
    return Float32Array.from({ length: size }, (_, i) => (distances[Math.floor(i / wide) * wide * 4 + (i % wide) * 2] * STEP) / 2);
  }

  private recolor(colors: InkColors) {
    const { paper, canvas: { width, height } } = this;
    this.seen = colors;
    paintPage(paper, colors);
    const fibers = paper.createPattern(this.makeFibers(colors.dark), 'repeat');
    if (fibers) {
      paper.fillStyle = fibers;
      paper.fillRect(0, 0, width, height);
    }
    for (const g of [this.forma, this.morph]) erase(g);
    this.written = 0;
  }

  private makeFibers(dark: boolean): HTMLCanvasElement {
    const tile = scratch(TILE, TILE), picture = tile.createImageData(TILE, TILE), k = 0.9 / (this.scale * this.ratio), strength = dark ? 0.014 : -0.022;
    for (let y = 0, at = 0; y < TILE; y++) for (let x = 0; x < TILE; x++, at += 4) {
      const fiber = (noise(x * k, y * k) + noise((x * k) / 7.5, y * k) - 1) * 0.5 * strength;
      picture.data.fill(fiber > 0 ? 255 : 0, at, at + 3);
      picture.data[at + 3] = Math.abs(fiber) * 255 + 0.5;
    }
    tile.putImageData(picture, 0, 0);
    return tile.canvas;
  }

  /** Adds the ink written since the last frame. */
  private write(until: number, colors: InkColors) {
    const { forma, morph, word } = this, from = this.written;
    if (until === from) return;
    for (const g of [forma, morph]) {
      if (until < from) erase(g);
      this.toPageUnits(g);
      g.strokeStyle = css(colors.forma);
    }
    for (const piece of this.pieces) if (piece.a.t < until && (until < from || piece.b.t > from)) strokePiece(piece.colored ? morph : forma, piece, until);
    this.written = until;
    if (until >= word.end) this.finishWord(colors);
  }

  private finishWord(colors: InkColors) {
    const { bare, lit, half: [hx, hy] } = this;
    for (const [g, inks] of [[bare, [this.forma, this.morph]], [lit, [this.morph]]] as const) {
      erase(g);
      for (const ink of inks) g.drawImage(ink.canvas, 0, 0);
      g.globalCompositeOperation = 'source-in';
    }
    bare.drawImage(this.paper.canvas, 0, 0);
    this.toPageUnits(lit);
    lit.fillStyle = this.gradient(lit, colors);
    lit.fillRect(-hx, -hy, hx * 2, hy * 2);
  }

  /** The logo gradient across "morph". */
  private gradient(g: CanvasRenderingContext2D, { stops }: InkColors): CanvasGradient {
    const [left, right] = this.word.morph, gradient = g.createLinearGradient(left, 0, right, 0);
    [0, MIDDLE_STOP, 1].forEach((at, i) => gradient.addColorStop(at, css(stops[i])));
    return gradient;
  }

  /** Fills the field with `distance` at each node. Returns whether any node is inside. */
  private measure(distance: (x: number, y: number, i: number) => number): boolean {
    const { field, grid: { wide, high, left, top } } = this;
    let inside = false;
    for (let y = 0, i = 0; y < high; y++) for (let x = 0; x < wide; x++, i++) {
      field[i] = distance(left + x * STEP, top + y * STEP, i);
      inside ||= field[i] < 0;
    }
    return inside;
  }

  private measureFlood({ pool: [px, py], pourWay, flood, drops }: PageMoment): boolean {
    const cos = Math.cos(pourWay), sin = Math.sin(pourWay), flying = drops.filter(([, , radius]) => radius > 0);
    // Young ink runs the way it poured.
    const stretch = 0.72 + 0.28 * smoothstep(60, 420, flood), rough = 0.75 * smoothstep(20, 300, flood);
    return this.measure((x, y) => {
      const dx = x - px, dy = y - py;
      let distance = Math.hypot((dx * cos + dy * sin) * stretch, dy * cos - dx * sin) - flood * (1 + wobble(x, y, 0.0042, 3) * rough);
      for (const [dropX, dropY, radius] of flying) {
        const drop = Math.hypot(x - dropX, y - dropY) - radius, near = Math.max(MELT - Math.abs(distance - drop), 0) / MELT;
        distance = Math.min(distance, drop) - near * near * MELT * 0.25;
      }
      return distance;
    });
  }

  /** What is left clings to "morph", and runs dry from the left. */
  private measureDrain({ thick, time }: PageMoment): boolean {
    const { wordField, word: { morph: [left, right] } } = this, drift = time * 12;
    return this.measure((x, y, i) => {
      const deep = Math.max(-14, thick - Math.max(0, right - x) * 0.16);
      return wordField[i] + Math.max(0, left + 30 - x) * 0.8 - deep * (1 + wobble(x + drift, y + drift, 0.0065, 9) * 0.7);
    });
  }

  private drawPool(moment: PageMoment, colors: InkColors) {
    const { g, grid, tones } = this, { width, height } = tones.canvas, cell = STEP * COARSE;
    this.paintTones(moment.time, colors);
    const outline = grid.outline(this.field);
    this.toPageUnits(g);
    g.save();
    g.clip(outline);
    g.drawImage(tones.canvas, grid.left - cell / 2, grid.top - cell / 2, width * cell, height * cell);
    g.globalCompositeOperation = 'lighter';
    for (const [lineWidth, part] of RIM) {
      g.lineWidth = lineWidth;
      g.strokeStyle = `rgba(255,255,255,${(colors.dark ? 0.26 : 0.34) * part})`;
      g.stroke(outline);
    }
    g.globalCompositeOperation = 'source-over';
    g.setTransform(1, 0, 0, 1, 0, 0);
    // Under the pool the word stays bare paper, until "morph" has drunk the ink around it.
    g.drawImage(this.bare.canvas, 0, 0);
    if (moment.stage === 2) {
      g.globalAlpha = 1 - smoothstep(4, 58, moment.thick);
      g.drawImage(this.lit.canvas, 0, 0);
    }
    g.restore();
  }

  /** Paints the loose ink's swirls, one pixel per coarse node. */
  private paintTones(time: number, { stops }: InkColors) {
    const { tones, field, grid: { wide, high, left, top }, word: { morph: [from, to] } } = this, { width, height } = tones.canvas;
    const picture = tones.createImageData(width, height), cell = STEP * COARSE;
    for (let row = 0, at = 0; row < height; row++) for (let column = 0; column < width; column++, at += 4) {
      const distance = field[Math.min(high - 1, row * COARSE) * wide + Math.min(wide - 1, column * COARSE)];
      if (distance > cell * 2) continue;
      const x = left + column * cell, y = top + row * cell;
      const fold = layeredNoise(x * 0.006 - time * 0.05, y * 0.006 - time * 0.05) * 1.5;
      const swirl = layeredNoise(x * 0.0034 + time * 0.1 + fold, y * 0.0034 - time * 0.06 + fold);
      const glint = Math.max(0, layeredNoise(x * 0.009 + swirl + time * 0.09, y * 0.009 + swirl + time * 0.09) - 0.52);
      const deep = Math.min(1, Math.max(0, -distance / 60));
      putGradient(picture.data, at, stops, (x + (swirl - 0.47) * 800 - from) / (to - from), 0.84 + 0.2 * deep, glint * glint * 1.2);
    }
    tones.putImageData(picture, 0, 0);
  }

  /** Cuts the hole that shows the menu. Its rim glows in the logo colors. */
  private drawHole(open: number, colors: InkColors) {
    const { g } = this;
    this.measure((x, y) => Math.hypot(x, y - 20) - open * (1 + wobble(x, y, 0.0045, 5) * 0.5));
    const outline = this.grid.outline(this.field);
    this.toPageUnits(g);
    g.strokeStyle = this.gradient(g, colors);
    for (const [lineWidth, alpha] of GLOW) {
      g.lineWidth = lineWidth;
      g.globalAlpha = alpha;
      g.stroke(outline);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'destination-out';
    g.fill(outline);
    g.globalCompositeOperation = 'source-over';
  }
}

function erase(g: CanvasRenderingContext2D) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
}

/** Draws a piece as far as the pen got by `until`. */
function strokePiece(g: CanvasRenderingContext2D, { a, b }: Piece, until: number, thinnest = 0) {
  const u = b.t > a.t ? Math.min(1, (until - a.t) / (b.t - a.t)) : 1;
  g.lineCap = 'round';
  g.lineWidth = Math.max(thinnest, (a.w + b.w) / 2);
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.lineTo(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u);
  g.stroke();
}
