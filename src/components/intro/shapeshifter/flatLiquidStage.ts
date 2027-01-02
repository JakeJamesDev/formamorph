import { css, type InkColors } from '../color';
import { ContourGrid } from '../contour';
import { clamp01, lerp } from '../easing';
import { FLAT_PIXELS, paintPage, pen, putGradient, scratch, smoothstep } from '../flatStage';
import { fitCanvas } from '../gl';
import { noise } from '../noise';
import { LiquidStage, PIECE, type PageMoment } from './liquidStage';
import { CELL, COLUMNS, FIRST_FORM, type Shapes } from './shapes';

/** Page units between two nodes of the field. */
const STEP = 4.5;
/** A drop thinner than this can fall between the nodes, so it is also drawn by itself. */
const THIN = STEP * 1.6;
/** Page units between two distances kept of a cell. It must land on whole pixels of the sheet. */
const DETAIL = 2;
const SIDE = CELL / DETAIL + 1;
/** How far a shape's pull reaches, in melts. */
const REACH = 7;
const FADED = Math.exp(-REACH);
/** How round a letter's corners get. */
const ROUND = 8;

type Body = NonNullable<PageMoment['body']>;
/** Nodes, both ends included. */
interface Box { x0: number; y0: number; x1: number; y1: number }

/**
 * Draws the liquid without a graphics card. It computes the shaders' field on a coarse grid, and fills its outline,
 * so the edge stays sharp.
 */
export class FlatLiquidStage extends LiquidStage {
  private readonly g: CanvasRenderingContext2D;
  /** Each cell's distances. Letters have round corners. */
  private readonly cells: Float32Array[];
  private grid = new ContourGrid([1, 1], STEP);
  /** At each node: the pull of all shapes, the part of it in color, and that part times its place in the gradient. */
  private pull = new Float32Array(0);
  private tint = this.pull;
  private shade = this.pull;
  private edge = this.pull;
  private seam = this.pull;
  private page = scratch(1, 1);
  private pageColors: InkColors | null = null;
  /** The liquid's two colors, before the outline cuts them. */
  private mixed = this.page;
  /** The gradient, one pixel per node. */
  private tones = this.page;

  constructor(canvas: HTMLCanvasElement, shapes: Shapes) {
    super(canvas, shapes);
    this.g = pen(canvas);
    this.cells = readCells(shapes.sheet);
  }

  resize(width: number, height: number) {
    const { canvas } = this;
    fitCanvas(canvas, width, height, FLAT_PIXELS);
    this.fit(width, height);
    this.grid = new ContourGrid(this.half, STEP);
    [this.pull, this.tint, this.shade, this.edge, this.seam] = Array.from({ length: 5 }, () => new Float32Array(this.grid.size));
    this.page = scratch(width, height);
    this.pageColors = null;
    this.mixed = scratch(canvas.width, canvas.height);
    this.tones = scratch(this.grid.wide, this.grid.high);
  }

  draw(moment: PageMoment, colors: InkColors) {
    const { g, canvas } = this, { clear, floor } = moment;
    const thin = this.addShapes(moment.melt);
    this.count = 0;
    if (colors !== this.pageColors) paintPage(this.page, colors);
    this.pageColors = colors;

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (clear < 1) {
      g.globalAlpha = 1 - clear;
      g.drawImage(this.page.canvas, 0, 0, canvas.width, canvas.height);
      g.globalAlpha = 1;
    }
    this.toPageUnits(g);
    if (floor.dark > 0) {
      const radius = floor.width * 0.62;
      g.fillStyle = `rgba(0,0,0,${floor.dark * (colors.dark ? 0.3 : 0.14)})`;
      g.beginPath();
      g.ellipse(0, floor.y, radius, radius * 0.13, 0, 0, Math.PI * 2);
      g.fill();
    }

    const box = this.measureEdge(moment);
    if (!box) return;
    const outline = this.grid.outline(this.edge);
    for (const [x, y, long, wide, turn] of thin) {
      outline.moveTo(x + Math.cos(turn) * long, y + Math.sin(turn) * long);
      // The way round the outline goes, so an overlap stays filled.
      outline.ellipse(x, y, long, wide, turn, 0, -Math.PI * 2, true);
    }
    this.fillLiquid(outline, box, moment, colors);
  }

  private toPageUnits(g: CanvasRenderingContext2D) {
    const { width, height } = this.canvas, k = width / 2 / this.half[0];
    g.setTransform(k, 0, 0, k, width / 2, height / 2);
  }

  /** Adds each shape's pull to the nodes it reaches. Returns the drops that are too thin for the grid. */
  private addShapes(melt: number): number[][] {
    const { grid, pull, tint, shade, cells } = this, { wide, high, left, top } = grid, thin: number[][] = [];
    pull.fill(0);
    tint.fill(0);
    shade.fill(0);
    for (let piece = 0; piece < this.count; piece++) {
      const [px, py, sx, sy, turn, cell, swell, formed, u, du, split] = this.data.subarray(piece * PIECE, (piece + 1) * PIECE);
      const round = cell < 0, least = Math.min(sx, sy);
      if (round && least < 0.3) continue;
      if (round && least < THIN) thin.push([px, py, sx, sy, turn]);
      const sin = Math.sin(turn), cos = Math.cos(turn), distances = cells[cell];
      const halfLong = round ? sx + REACH * melt : (CELL / 2) * sx, halfWide = round ? sy + REACH * melt : (CELL / 2) * sy;
      const reachX = Math.abs(cos) * halfLong + Math.abs(sin) * halfWide, reachY = Math.abs(sin) * halfLong + Math.abs(cos) * halfWide;
      const x0 = Math.max(0, Math.ceil((px - reachX - left) / STEP)), x1 = Math.min(wide - 1, Math.floor((px + reachX - left) / STEP));
      const y0 = Math.max(0, Math.ceil((py - reachY - top) / STEP)), y1 = Math.min(high - 1, Math.floor((py + reachY - top) / STEP));
      for (let y = y0; y <= y1; y++) for (let x = x0, i = y * wide + x0; x <= x1; x++, i++) {
        const dx = left + x * STEP - px, dy = top + y * STEP - py;
        // The node in the shape's own space.
        const ownX = (cos * dx + sin * dy) / sx, ownY = (cos * dy - sin * dx) / sy;
        let distance: number, fade = 1;
        if (round) {
          const near = Math.hypot(ownX, ownY), slope = Math.hypot(ownX / sx, ownY / sy);
          distance = slope > 1e-6 ? (near * (near - 1)) / slope : -least;
        } else {
          const inX = ownX + CELL / 2, inY = ownY + CELL / 2, border = Math.min(inX, inY, CELL - inX, CELL - inY);
          if (border <= 0) continue;
          distance = readBetween(distances, inX / DETAIL, inY / DETAIL);
          if (cell >= FIRST_FORM && formed < 1) distance = lerp(Math.hypot(ownX, ownY - 15) - 100, distance, formed);
          distance = distance * least - swell;
          fade = smoothstep(0, 40, border);
        }
        const weight = (Math.exp(-Math.max(distance, -8 * melt) / melt) - FADED) * fade;
        if (weight <= 0) continue;
        const colored = smoothstep(-3, 3, dx - split) * weight;
        pull[i] += weight;
        tint[i] += colored;
        shade[i] += (u + du * dx) * colored;
      }
    }
    return thin;
  }

  /** Turns the pull into the distance to the liquid's edge. Returns the nodes around the liquid, or null when there is none. */
  private measureEdge({ melt, wobble, time }: PageMoment): Box | null {
    const { grid, pull, edge } = this, { wide, high, left, top } = grid, drift = time * 0.7;
    let x0 = wide, x1 = -1, y0 = high, y1 = -1;
    for (let y = 0, i = 0; y < high; y++) for (let x = 0; x < wide; x++, i++) {
      edge[i] = REACH * melt;
      if (pull[i] <= FADED) continue;
      edge[i] = -melt * Math.log(pull[i]);
      if (wobble) edge[i] += (noise((left + x * STEP) * 0.02 + drift, (top + y * STEP) * 0.02 + drift) - 0.5) * wobble;
      if (edge[i] >= STEP * 2) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = y;
    }
    return x1 < x0 ? null : { x0, y0, x1, y1 };
  }

  private fillLiquid(outline: Path2D, box: Box, moment: PageMoment, colors: InkColors) {
    const { g, canvas, mixed, tones, grid, seam } = this;
    const picture = this.paintTones(box, moment, colors);
    if (!picture) {
      g.fillStyle = css(colors.forma);
      g.fill(outline);
      return;
    }
    tones.putImageData(picture, 0, 0);
    const { width, height } = picture;
    const place = [grid.left + (box.x0 - 0.5) * STEP, grid.top + (box.y0 - 0.5) * STEP, width * STEP, height * STEP] as const;
    this.toPageUnits(mixed);
    mixed.fillStyle = css(colors.forma);
    mixed.fillRect(...place);
    mixed.save();
    mixed.clip(grid.outline(seam));
    mixed.drawImage(tones.canvas, 0, 0, width, height, ...place);
    mixed.restore();

    // Copies only the part around the liquid.
    const k = canvas.width / 2 / this.half[0];
    const x = Math.max(0, Math.floor(place[0] * k + canvas.width / 2)), y = Math.max(0, Math.floor(place[1] * k + canvas.height / 2));
    const w = Math.min(canvas.width - x, Math.ceil(place[2] * k)), h = Math.min(canvas.height - y, Math.ceil(place[3] * k));
    if (w <= 0 || h <= 0) return;
    g.save();
    g.clip(outline);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(mixed.canvas, x, y, w, h, x, y, w, h);
    g.restore();
  }

  /** Paints the gradient around the liquid, and measures the seam between it and the text color. Returns null when nothing is in the gradient. */
  private paintTones({ x0, y0, x1, y1 }: Box, { time, body }: PageMoment, colors: InkColors): ImageData | null {
    const { grid, pull, tint, shade, seam } = this, { wide, left, top } = grid;
    const picture = this.tones.createImageData(x1 - x0 + 1, y1 - y0 + 1);
    let colored = false;
    seam.fill(1);
    for (let y = y0, at = 0; y <= y1; y++) for (let x = x0, i = y * wide + x0; x <= x1; x++, i++, at += 4) {
      let u: number;
      if (body) [seam[i], u] = marbleAt(left + x * STEP, top + y * STEP, time, body);
      else {
        seam[i] = pull[i] > 1e-4 ? 0.5 - tint[i] / pull[i] : 1;
        u = tint[i] > 1e-5 ? shade[i] / tint[i] : 0;
      }
      colored ||= seam[i] < 0;
      putGradient(picture.data, at, colors.stops, u);
    }
    return colored ? picture : null;
  }
}

/** The body's own pattern: the distance to its seam, below 0 in the gradient, and the place in the gradient. */
function marbleAt(x: number, y: number, time: number, { y: middle, size, amount, reach, sort, split, span }: Body): [number, number] {
  const px = x * size, py = (y - middle) * size, drift = time * 0.35, back = 7 - time * 0.3;
  const warpX = noise(px + drift, py + drift) * 2.2, warpY = noise(px + back, py + back) * 2.2;
  const side = lerp(noise(px * 1.1 + warpX, py * 1.1 + warpY) - lerp(0.95, 0.2, amount), (x - split) / 240, sort);
  const u = clamp01(noise(px * 0.8 - warpX + 20, py * 0.8 - warpY + 20) * 1.5 - 0.25) * reach;
  return [amount > 0.001 ? -side : 1, lerp(u, (x - split) / span, sort)];
}

/** Reads a cell between its kept distances. */
function readBetween(distances: Float32Array, x: number, y: number): number {
  const column = Math.min(SIDE - 2, Math.floor(x)), row = Math.min(SIDE - 2, Math.floor(y)), i = row * SIDE + column, u = x - column;
  return lerp(lerp(distances[i], distances[i + 1], u), lerp(distances[i + SIDE], distances[i + SIDE + 1], u), y - row);
}

/** Copies the sheet's cells at a lower detail. */
function readCells({ distances, width, height }: Shapes['sheet']): Float32Array[] {
  const side = width / COLUMNS, detail = side / CELL, last = side - 1;
  // The mean distance around a point is the same on a straight edge and larger at a corner, so corners go round.
  const around = Array.from({ length: 8 }, (_, i) => [Math.round(ROUND * detail * Math.cos((i * Math.PI) / 4)), Math.round(ROUND * detail * Math.sin((i * Math.PI) / 4))]);
  const center = [[0, 0]];
  return Array.from({ length: (height / side) * COLUMNS }, (_, cell) => {
    const from = Math.floor(cell / COLUMNS) * side * width + (cell % COLUMNS) * side, out = new Float32Array(SIDE * SIDE);
    const spots = cell < FIRST_FORM ? around : center;
    for (let row = 0, i = 0; row < SIDE; row++) for (let column = 0; column < SIDE; column++, i++) {
      const x = column * DETAIL * detail, y = row * DETAIL * detail;
      let sum = 0;
      for (const [dx, dy] of spots) sum += distances[from + Math.min(last, Math.max(0, y + dy)) * width + Math.min(last, Math.max(0, x + dx))];
      out[i] = sum / spots.length;
    }
    return out;
  });
}
