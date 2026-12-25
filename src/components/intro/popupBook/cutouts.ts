import { css, mix, type Rgb } from '../color';
import { smooth, span } from '../easing';
import type { InkColors } from '../color';

type Points = readonly (readonly [number, number])[];

/** The theme as paper colors. */
export interface PaperColors {
  far: Rgb;
  mid: Rgb;
  near: Rgb;
  pale: Rgb;
  sun: Rgb;
  /** The cut edge of every piece. */
  edge: Rgb;
  cover: Rgb;
  /** The three pages, in the order of the spreads. */
  pages: { forest: Rgb; sea: Rgb; name: Rgb };
  /** The sides of the page block. */
  block: Rgb;
  /** How dark the book's shadow on the table is. */
  shadow: number;
  ink: InkColors;
}

// Every shape is in page units, with x from the fold and y up from the page.

/** Cuts a shape out of paper: its color, then a pale edge just inside the outline. */
export function cut(g: CanvasRenderingContext2D, path: Path2D, color: Rgb, { edge }: PaperColors, width = 0.012) {
  g.save();
  g.fillStyle = css(color);
  g.fill(path);
  g.clip(path);
  g.strokeStyle = css(mix(color, edge, 0.6));
  g.lineWidth = width * 2;
  g.lineJoin = 'round';
  g.stroke(path);
  g.restore();
}

export function round(x: number, y: number, r: number) {
  const path = new Path2D();
  path.arc(x, y, r, 0, Math.PI * 2);
  return path;
}

export function corners(points: Points) {
  const path = new Path2D();
  for (const [x, y] of points) path.lineTo(x, y);
  path.closePath();
  return path;
}

/** A strip as wide as its sheet, whose top follows `top`. Its foot goes below the sheet, so no edge shows there. */
export function ridge(w: number, top: (x: number) => number) {
  const path = new Path2D();
  path.moveTo(-w, -0.1);
  for (let x = -w; x <= w + 1e-6; x += 0.01) path.lineTo(x, top(x));
  path.lineTo(w, -0.1);
  path.closePath();
  return path;
}

/** Runs a strip out to nothing at both ends of its sheet, so the sheet's straight sides never show. */
export const taper = (w: number, x: number) => smooth(span(w - Math.abs(x), 0, 0.26));

const cusps = (x: number) => 1 - Math.abs(Math.sin(((x + 0.18) * Math.PI) / 0.36)) ** 0.7;
/** Low water: small cusps from edge to edge. */
export const water = (w: number, base: number, height: number) => ridge(w, (x) => base + height * cusps(x));
/** Water that runs out at both ends. */
export const shoal = (w: number, base: number, height: number) => ridge(w, (x) => (base + height * cusps(x)) * taper(w, x));

/** Round tops side by side, joined down to `floor`. Each is its middle and its radius. */
export const lumps = (w: number, floor: number, balls: readonly (readonly [number, number, number])[], squash = 1) => ridge(w, (x) => balls.reduce((top, [at, y, size]) => {
  const d = size ** 2 - ((x - at) * squash) ** 2;
  return d > 0 ? Math.max(top, y + Math.sqrt(d)) : top;
}, floor));

export function pine(x: number, h: number) {
  const path = new Path2D(), w = 0.24 + h * 0.27, tiers = [0, 1, 2, 3], stem = w * 0.09;
  const edge = (i: number): [number, number] => [w * 0.5 * (1 - i * 0.2), h * (0.16 + 0.2 * i)];
  path.moveTo(x - stem, -0.1);
  path.lineTo(x - stem, h * 0.16);
  for (const i of tiers) {
    const [half, y] = edge(i);
    path.lineTo(x - half, y);
    path.lineTo(x - half * 0.42, y + h * 0.2);
  }
  path.lineTo(x, h);
  for (const i of tiers.toReversed()) {
    const [half, y] = edge(i);
    path.lineTo(x + half * 0.42, y + h * 0.2);
    path.lineTo(x + half, y);
  }
  path.lineTo(x + stem, h * 0.16);
  path.lineTo(x + stem, -0.1);
  path.closePath();
  return path;
}

/** A wave that breaks to the right, with foam on its lip. */
export function wave(g: CanvasRenderingContext2D, x: number, h: number, color: Rgb, paper: PaperColors) {
  const at = (u: number, v: number) => `${x + u * h * 0.8} ${v * h}`;
  const lip = `C ${at(0, 1)} ${at(0.36, 1.04)} ${at(0.74, 0.66)}`;
  const back = `M ${at(-1, -0.3)} L ${at(-1, 0.06)} C ${at(-0.66, 0.14)} ${at(-0.42, 0.56)} ${at(-0.2, 0.8)}`;
  const hollow = `C ${at(0.46, 0.8)} ${at(0.18, 0.72)} ${at(0.14, 0.46)} C ${at(0.1, 0.24)} ${at(0.36, 0.08)} ${at(0.7, 0.04)} L ${at(0.7, -0.3)} Z`;
  cut(g, new Path2D(`${back} ${lip} ${hollow}`), color, paper);
  g.fillStyle = css(mix(paper.pale, paper.edge, 0.5));
  g.fill(new Path2D(`M ${at(-0.2, 0.8)} ${lip} C ${at(0.42, 0.86)} ${at(0.12, 0.84)} ${at(-0.2, 0.8)} Z`));
}

/** One ray that points `angle` away from the middle `(0, y)`. */
export function ray(y: number, angle: number, from: number, to: number) {
  const half = 0.085, at = (a: number, r: number): [number, number] => [Math.cos(angle + a) * r, y + Math.sin(angle + a) * r];
  return corners([at(-half * 0.35, from), at(-half, to), at(half, to), at(half * 0.35, from)]);
}

/** The halves of a sheet come forward from the fold, which bends a circle's top. This draws it higher toward the sides. */
export function level(g: CanvasRenderingContext2D, draw: () => void) {
  for (const side of [-1, 1]) {
    g.save();
    g.beginPath();
    g.rect(side < 0 ? -2 : 0, -1, 2, 4);
    g.clip();
    g.transform(1, side * 0.067, 0, 1, 0, 0);
    draw();
    g.restore();
  }
}
