/**
 * The hand-made cursive "Formamorph": pen paths in stroke order, with pointed-pen widths and writing speed.
 * Glyph units: x-height 100, baseline y 0, y down. Letters are drawn upright, then slanted.
 */

export interface PenSample { x: number; y: number; w: number; /** Seconds from the first touch of the pen. */ t: number }
export interface PenStroke { samples: PenSample[]; /** Writes in the logo gradient, not the text color. */ colored: boolean; start: number; end: number }
export interface PenPoint { x: number; y: number; w: number; /** The nib touches the page. */ down: boolean }

const SLANT = 0.47;
/** The thinnest and the thickest line the nib draws. */
const HAIR = 4.6, SHADE = 25;
/** Spacing of the samples along a stroke. */
const STEP = 2.5;
/** Page units the pen writes in a second on a straight, light stroke. */
const PEN_SPEED = 2900;

type Point = [number, number];
type Curve = [Point, Point, Point, Point];

// Each path is a start point, then cubic triples.
const F_STEM = [74, -212, 60, -160, 46, -92, 28, -42, 16, -10, -4, 5, -26, 2, -44, 0, -50, -20, -34, -30];
const F_BAR = [-34, -176, -52, -176, -58, -206, -30, -222, 10, -242, 66, -204, 150, -238];
const F_CROSS = [0, -108, 20, -124, 60, -96, 118, -122];
const O = [30, -101, 8, -98, -4, -70, -4, -44, -4, -16, 10, 1, 28, 1, 50, 1, 64, -30, 64, -58, 64, -86, 50, -102, 34, -100, 16, -98, 22, -74, 44, -74, 62, -74, 76, -84, 90, -100];
/** The way into an o that follows another letter. */
const INTO_O = [2, -76, 9, -92, 20, -101, 32, -101, 41, -101, 48, -97, 53, -90, 46, -99, 37, -101];
const R = [6, -112, 9, -98, 20, -93, 32, -94, 43, -95, 45, -86, 44, -72, 42, -50, 41, -36, 41, -24, 41, -6, 47, 1, 57, 1, 70, 1, 82, -14, 92, -36];
const M = [4, -36, 15, -60, 25, -101, 39, -101, 53, -101, 55, -88, 55, -72, 55, -48, 55, -24, 55, 0, 57, -40, 69, -101, 93, -101, 107, -101, 109, -88, 109, -72, 109, -48, 109, -24, 109, 0,
  111, -40, 123, -101, 147, -101, 161, -101, 163, -88, 163, -72, 163, -56, 163, -40, 163, -26, 163, -8, 169, 1, 181, 1, 195, 1, 207, -14, 217, -36];
const A = [2, -74, 10, -92, 22, -101, 36, -101, 48, -101, 58, -95, 63, -85, 56, -96, 46, -101, 34, -101, 10, -100, -4, -70, -4, -42, -4, -14, 8, 1, 24, 1, 44, 1, 58, -34, 66, -100, 64, -72, 63, -50, 63, -28, 63, -8, 69, 1, 81, 1, 95, 1, 107, -14, 117, -36];
const P = [4, -36, 15, -60, 27, -100, 34, -140, 34, -60, 34, 20, 34, 98, 34, 70, 34, 10, 37, -24, 41, -66, 56, -101, 76, -101, 96, -101, 105, -76, 105, -52, 105, -20, 91, 1, 71, 1, 56, 1, 46, -8, 40, -22, 50, 8, 98, 14, 130, -36];
const H = [4, -36, 20, -62, 68, -160, 68, -214, 68, -238, 62, -248, 53, -248, 41, -248, 35, -228, 35, -190, 35, -130, 35, -60, 35, 0, 37, -40, 49, -101, 75, -101, 91, -101, 93, -86, 93, -70, 93, -56, 93, -42, 93, -28, 93, -8, 99, 1, 111, 1];
/** Leaves the h, loops back and underlines the word. */
const TAIL = [111, 1, 150, 1, 186, -46, 236, -46, 296, -46, 316, 46, 226, 98, 130, 152, -80, 140, -300, 126, -500, 113, -690, 92, -800, 118, -850, 132, -846, 164, -808, 158, -782, 152, -786, 130, -806, 132];

/** One stroke before the pen: its path, the pause before it, and what shapes its width. */
interface Run {
  curves: Curve[];
  gap: number;
  colored?: boolean;
  /** Extra width in the middle of a long flourish. */
  swell?: number;
  /** Stays light from this share of the stroke on. */
  lightFrom?: number;
  end?: 'flick' | 'pool';
}

const curvesOf = (path: number[], shift: number): Curve[] => {
  const point = (i: number): Point => [path[i] + shift, path[i + 1]];
  const curves: Curve[] = [];
  for (let i = 0; i + 7 < path.length; i += 6) curves.push([point(i), point(i + 2), point(i + 4), point(i + 6)]);
  return curves;
};

/** The stroke that joins the end of one letter to the start of the next, leaving and arriving along both. */
const join = (last: Curve, first: Curve, isR: boolean): Curve | null => {
  const [, , before, from] = last, [to, after] = first;
  const reach = Math.hypot(to[0] - from[0], to[1] - from[1]) * 0.36;
  if (reach <= 1) return null;
  const out = Math.atan2(from[1] - before[1], from[0] - before[0]);
  const into = isR ? -0.9 : Math.atan2(after[1] - to[1], after[0] - to[0]);
  return [from, [from[0] + Math.cos(out) * reach, from[1] + Math.sin(out) * reach], [to[0] - Math.cos(into) * reach, to[1] - Math.sin(into) * reach], to];
};

function runs(): Run[] {
  const out: Run[] = [
    { curves: curvesOf(F_STEM, 0), gap: 0, end: 'pool' },
    { curves: curvesOf(F_BAR, 0), gap: 0.16, swell: 15, end: 'flick' },
    { curves: curvesOf(F_CROSS, 0), gap: 0.12, swell: 11, end: 'flick' },
  ];
  /** Each letter's path, the step to the next letter's origin, and where an o's exit loop turns light. */
  const letters: [path: number[], step: number, lightFrom?: number][] = [[O, 95, 0.7], [R, 88], [M, 216], [A, 113], [M, 216], [[...INTO_O, ...O], 95, 0.7], [R, 88], [P, 127], [H, 0]];
  let x = 132, last: Curve | null = null;
  letters.forEach(([path, step, lightFrom], i) => {
    const own = curvesOf(path, x), joined: Curve | null = last && join(last, own[0], path === R);
    out.push({ curves: joined ? [joined, ...own] : own, gap: i === 0 ? 0.14 : path === H ? 0 : 0.05, colored: i > 3, lightFrom });
    last = own[own.length - 1];
    x += step;
  });
  out.push({ curves: curvesOf(TAIL, x), gap: 0, colored: true, swell: 12, lightFrom: 0, end: 'pool' });
  return out;
}

/** A stroke's points at an even spacing. */
function flatten(curves: Curve[]): Point[] {
  const raw: Point[] = [curves[0][0]];
  for (const [a, b, c, d] of curves) for (let i = 1; i <= 40; i++) {
    const u = i / 40, v = 1 - u, p = v * v * v, q = 3 * v * v * u, r = 3 * v * u * u, s = u * u * u;
    raw.push([a[0] * p + b[0] * q + c[0] * r + d[0] * s, a[1] * p + b[1] * q + c[1] * r + d[1] * s]);
  }
  const out: Point[] = [raw[0]];
  let carry = 0;
  for (let i = 1; i < raw.length; i++) {
    const [ax, ay] = raw[i - 1], [bx, by] = raw[i], length = Math.hypot(bx - ax, by - ay);
    let at = STEP - carry;
    for (; at <= length; at += STEP) out.push([ax + ((bx - ax) * at) / length, ay + ((by - ay) * at) / length]);
    carry = length - (at - STEP);
  }
  return out;
}

const blur = (values: number[], radius: number) => values.map((_, i) => {
  let sum = 0, weight = 0;
  for (let k = -radius; k <= radius; k++) {
    const near = 1 - Math.abs(k) / (radius + 1);
    sum += values[Math.min(values.length - 1, Math.max(0, i + k))] * near;
    weight += near;
  }
  return sum / weight;
});

/** The line's width at each point: thin upstrokes, heavy downstrokes, and the way the stroke ends. */
function widthsOf(run: Run, down: number[]): number[] {
  const n = down.length;
  const widths = blur(down.map((v, i) => {
    const press = Math.min(1, Math.max(0, (v - 0.08) / 0.86));
    const light = run.lightFrom === undefined || i / n <= run.lightFrom ? 1 : run.lightFrom ? 0.16 : 0;
    const swell = run.swell ? Math.sin((i / n) * Math.PI) ** 2 * run.swell : 0;
    return HAIR + (SHADE - HAIR) * light * press * press * (3 - 2 * press) + swell;
  }), 5);
  const pool = run.swell ? 6 : 7;
  return widths.map((w, i) => {
    const left = n - 1 - i;
    // The pen flicks off the page to a point, or ink pools where it stops.
    if (run.end === 'flick' && left < 34) return w * (0.25 + 0.75 * (left / 34));
    if (run.end === 'pool' && left < 16) return w + pool * Math.exp(-(((left - 3) / 5) ** 2));
    return w;
  });
}

function write(run: Run, start: number): PenStroke {
  const points = flatten(run.curves), n = points.length;
  const down = points.map((_, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)];
    return (b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
  });
  const widths = widthsOf(run, down), slanted = points.map(([x, y]): Point => [x - y * SLANT, y]);
  let t = start;
  const samples = slanted.map(([x, y], i): PenSample => {
    const sample = { x, y, w: widths[i], t };
    const a = slanted[Math.max(0, i - 3)], c = slanted[Math.min(n - 1, i + 3)];
    let turn = Math.abs(Math.atan2(c[1] - y, c[0] - x) - Math.atan2(y - a[1], x - a[0]));
    if (turn > Math.PI) turn = 2 * Math.PI - turn;
    const step = i < n - 1 ? Math.hypot(slanted[i + 1][0] - x, slanted[i + 1][1] - y) : 0;
    // The pen slows in tight curves, presses slowly down and springs up.
    t += (step / PEN_SPEED) * (1 + Math.min(1.6, turn * 1.8) + Math.max(0, down[i]) ** 2 * 1.25);
    return sample;
  });
  return { samples, colored: run.colored ?? false, start, end: t };
}

/** The written word, its middle at 0, 0. */
export interface Lettering {
  strokes: PenStroke[];
  width: number;
  /** Pen times: where the underline starts, and where the pen stops. */
  tail: number;
  end: number;
  /** Left and right edge of "morph". */
  morph: [number, number];
  penAt(t: number): PenPoint;
}

export function letterFormamorph(): Lettering {
  const strokes: PenStroke[] = [];
  let t = 0;
  for (const run of runs()) {
    const stroke = write(run, t + run.gap);
    strokes.push(stroke);
    t = stroke.end;
  }
  const tail = strokes[strokes.length - 1], letters = strokes.slice(0, -1).flatMap((s) => s.samples), all = strokes.flatMap((s) => s.samples);
  const xs = all.map((p) => p.x), left = Math.min(...xs), right = Math.max(...xs);
  const midX = (left + right) / 2, midY = (Math.min(...letters.map((p) => p.y)) + Math.max(...all.map((p) => p.y))) / 2;
  for (const p of all) { p.x -= midX; p.y -= midY; }

  const penAt = (at: number): PenPoint => {
    const found = strokes.findIndex((s) => at <= s.end), index = found < 0 ? strokes.length - 1 : found;
    const { samples, start } = strokes[index];
    if (at < start && index > 0) {
      const from = strokes[index - 1], a = from.samples[from.samples.length - 1], b = samples[0];
      const u = (at - from.end) / (start - from.end), e = u * u * (3 - 2 * u);
      const joined = Math.hypot(b.x - a.x, b.y - a.y) < 6;
      return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e - (joined ? 0 : Math.sin(Math.PI * e) * 30), w: b.w, down: joined };
    }
    let lo = 0, hi = samples.length - 1;
    while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (samples[mid].t <= at) lo = mid; else hi = mid; }
    const a = samples[lo], b = samples[hi], u = b.t > a.t ? Math.min(1, Math.max(0, (at - a.t) / (b.t - a.t))) : 0;
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, w: a.w + (b.w - a.w) * u, down: at <= tail.end };
  };

  const firstColored = strokes.find((s) => s.colored) ?? tail;
  return { strokes, width: right - left, tail: tail.start, end: tail.end, morph: [firstColored.samples[0].x, Math.max(...letters.map((p) => p.x))], penAt };
}
