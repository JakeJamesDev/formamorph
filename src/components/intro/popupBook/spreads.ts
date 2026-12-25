import { INTRO_FONT_FAMILY } from '@/lib/introFont';
import { css, mix, NIGHT, WHITE, type InkColors, type Rgb } from '../color';
import { lerp } from '../easing';
import { corners, cut, level, lumps, pine, ray, ridge, round, shoal, taper, water, wave, type PaperColors } from './cutouts';

type Draw = (g: CanvasRenderingContext2D, paper: PaperColors) => void;

/** One sheet of paper across the fold. It stands up as its pages open. */
export interface Sheet {
  /** How far in front of the page's middle it is glued. */
  z: number;
  /** Degrees between each glued edge and the fold. Below 90, the sheet falls back as the pages close. */
  lean: number;
  /** Half its width, and its height. */
  w: number;
  h: number;
  /** Drawn in its own colors, with no light or shadow on it. */
  plain?: boolean;
  draw: Draw;
}

export type SpreadName = keyof PaperColors['pages'];

export const PAGE_WIDTH = 1.62, PAGE_DEPTH = 2;

// The moon, the sun and the middle of the rays lie on the same spot of the page when it is flat, so one turns into
// the next with the page.
const LEAN = 82, SKY_Z = 0.28, DISC = 0.31, DISC_Y = 0.64, RAYS_Z = 0.06, RAYS_Y = 0.42;

const FOREST: readonly Sheet[] = [
  { z: SKY_Z, lean: LEAN, w: 1.35, h: 1.22, draw(g, p) {
    level(g, () => cut(g, round(0, DISC_Y, DISC), p.pale, p));
    cut(g, ridge(1.35, (x) => (0.44 + 0.1 * Math.cos(x * 4.6 + 2.6) + 0.05 * Math.cos(x * 2 + 1)) * taper(1.35, x)), p.far, p);
  } },
  { z: 0.43, lean: LEAN, w: 1.42, h: 1.06, draw(g, p) {
    const color = mix(p.far, p.mid, 0.3);
    for (const [x, h] of [[0.5, 0.8], [0.9, 1.04], [-0.52, 0.74], [-0.86, 0.98], [-1.19, 0.82]]) cut(g, pine(x, h), color, p);
    cut(g, ridge(1.42, (x) => (0.12 + 0.03 * Math.sin(x * 4)) * taper(1.42, x)), color, p);
  } },
  { z: 0.58, lean: LEAN, w: 1.42, h: 0.88, draw(g, p) {
    for (const [x, h] of [[0.74, 0.66], [1.16, 0.6], [-0.92, 0.68], [-1.22, 0.54]]) cut(g, pine(x, h), p.mid, p);
    // A cottage at the fold, with its window lit.
    cut(g, corners([[-0.3, -0.1], [-0.3, 0.3], [0.3, 0.3], [0.3, -0.1]]), p.near, p);
    cut(g, corners([[-0.27, 0.36], [-0.27, 0.62], [-0.17, 0.62], [-0.17, 0.36]]), p.near, p);
    cut(g, new Path2D('M 0 0.85 C 0.07 0.62 0.2 0.42 0.42 0.27 L -0.42 0.27 C -0.2 0.42 -0.07 0.62 0 0.85 Z'), mix(p.pale, p.edge, 0.25), p);
    cut(g, corners([[-0.21, 0.09], [-0.21, 0.21], [-0.09, 0.21], [-0.09, 0.09]]), p.pale, p, 0.006);
    cut(g, corners([[0.07, -0.1], [0.07, 0.19], [0.19, 0.19], [0.19, -0.1]]), mix(p.near, NIGHT, 0.55), p, 0.006);
    cut(g, ridge(1.42, (x) => 0.05 + 0.02 * Math.sin(x * 5 + 2) + 0.05 * Math.min(1, Math.abs(x))), p.mid, p);
  } },
  { z: 0.76, lean: LEAN, w: 1.35, h: 0.34, draw(g, p) {
    const bushes = [[0.5, -0.02, 0.13], [0.72, 0, 0.18], [0.98, 0.02, 0.22], [1.24, 0, 0.18], [-0.46, -0.03, 0.12], [-0.7, 0, 0.17], [-0.96, 0.02, 0.21], [-1.22, 0, 0.17]] as const;
    cut(g, lumps(1.35, 0.03, bushes), mix(p.mid, p.pale, 0.45), p);
  } },
];

const CLOUD = [[-0.36, 0.33, 0.09], [-0.17, 0.38, 0.14], [0.06, 0.42, 0.17], [0.27, 0.36, 0.12], [0.42, 0.33, 0.07]] as const;

/** Each piece stands where the forest had one: the sun for the moon, waves for the pines, a ship for the cottage. */
const SEA: readonly Sheet[] = [
  { z: SKY_Z, lean: LEAN, w: 1.35, h: 1.24, draw(g, p) {
    level(g, () => {
      for (let i = 0; i < 24; i++) cut(g, ray(DISC_Y, (i * Math.PI) / 12, 0.2, i % 2 ? 0.47 : 0.56), p.near, p, 0.007);
      cut(g, round(0, DISC_Y, DISC), p.sun, p);
    });
    // Long flat clouds. They rest on the horizon.
    for (const [x, k] of [[-0.71, 0.92], [0.76, 0.8]]) cut(g, lumps(1.35, 0, CLOUD.map(([dx, y, size]) => [x + dx * k, y, size * k] as const), 0.8), mix(p.pale, p.edge, 0.45), p);
    cut(g, ridge(1.35, (x) => 0.34 * taper(1.35, x)), mix(p.far, p.mid, 0.1), p);
  } },
  { z: 0.43, lean: LEAN, w: 1.42, h: 1.06, draw(g, p) {
    const color = mix(p.far, p.mid, 0.45);
    for (const [x, h] of [[1.08, 0.56], [0.6, 0.5], [-0.58, 0.5], [-0.99, 0.62]]) wave(g, x, h, color, p);
    cut(g, ridge(1.42, (x) => 0.17 * taper(1.42, x)), color, p);
  } },
  { z: 0.58, lean: LEAN, w: 1.42, h: 0.88, draw(g, p) {
    // The ship: the mast at the fold, and a sail to each side. The left one is the cottage's right slope, mirrored.
    cut(g, new Path2D('M 0 0.85 C -0.07 0.62 -0.2 0.42 -0.42 0.27 L 0 0.27 Z'), mix(p.pale, p.edge, 0.25), p);
    cut(g, new Path2D('M 0 0.74 C 0.3 0.68 0.46 0.5 0.48 0.27 L 0 0.27 Z'), mix(p.pale, p.edge, 0.6), p);
    cut(g, corners([[0, 0.87], [0.17, 0.81], [0, 0.755]]), p.near, p, 0.006);
    cut(g, corners([[-0.013, 0.2], [-0.013, 0.87], [0.013, 0.87], [0.013, 0.2]]), mix(p.near, NIGHT, 0.45), p, 0.003);
    cut(g, new Path2D('M -0.54 0.3 L 0.58 0.3 C 0.54 0.14 0.44 0.0 0.34 -0.1 L -0.32 -0.1 C -0.42 0.02 -0.5 0.16 -0.54 0.3 Z'), p.near, p);
    const color = mix(p.mid, p.far, 0.2);
    for (const [x, h] of [[1.18, 0.33], [0.78, 0.3], [-0.79, 0.3], [-1.17, 0.31]]) wave(g, x, h, color, p);
    cut(g, ridge(1.42, (x) => 0.09 * taper(1.42, x)), color, p);
  } },
  { z: 0.76, lean: LEAN, w: 1.35, h: 0.34, draw: (g, p) => cut(g, water(1.35, 0.03, 0.09), p.mid, p) },
];

const NAME_WIDTH = 1.5, SIZE = 100, SPACE = 4;
/** The sizes of the paper backing around the letters, and of the pale rim around it. */
const BACKING = 0.063, RIM = 0.071;

/** One sheet: the waves, a paper backing that joins the letters, and the letters. */
const drawName: Draw = (g, p) => {
  const { dark, forma, stops } = p.ink;
  g.font = `700 ${SIZE}px '${INTRO_FONT_FAMILY}'`;
  g.letterSpacing = `${SPACE}px`;
  // Letters are in font units from here on, and `k` page units make one.
  const whole = g.measureText('Formamorph'), end = whole.width - SPACE, k = (NAME_WIDTH * 2 * 0.94) / end;
  // The fold falls between the two halves of the logo.
  const fold = g.measureText('Forma').width, foot = whole.actualBoundingBoxDescent + 0.085 / k, x0 = -fold * k + 0.012;
  const small = g.measureText('x').actualBoundingBoxAscent;
  const inLetters = (draw: () => void) => {
    g.save();
    g.transform(k, 0, 0, -k, x0, foot * k);
    draw();
    g.restore();
  };
  const rim = css(mix(stops[0], WHITE, dark ? 0.35 : 0.55));
  const backing = css(dark ? mix(NIGHT, stops[0], 0.14) : mix(WHITE, stops[0], 0.03));

  inLetters(() => {
    g.lineJoin = 'round';
    for (const [pad, color] of [[RIM, rim], [BACKING, backing]] as const) {
      g.strokeStyle = g.fillStyle = color;
      g.lineWidth = (pad * 2) / k;
      g.strokeText('Formamorph', 0, 0);
      // The band closes the gaps between the letters.
      g.fillRect(6, -small * 0.86, end - 12, small * 0.86 + pad / k);
    }
  });
  cut(g, water(NAME_WIDTH, 0.05, 0.09), p.mid, p);

  // The tail of the "p" keeps its backing where it crosses the waves.
  const p0 = g.measureText('Formamor').width, tail = g.measureText('p');
  const left = p0 - tail.actualBoundingBoxLeft, stem = (tail.actualBoundingBoxRight + tail.actualBoundingBoxLeft) * 0.27;
  const tongue = (pad: number, color: string) => inLetters(() => {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(left - pad / k, -small, stem + (pad * 2) / k, small + tail.actualBoundingBoxDescent + pad / k, pad / k);
    g.fill();
  });
  g.save();
  g.clip(water(NAME_WIDTH, 0.062, 0.09));
  tongue(RIM, rim);
  g.restore();
  tongue(BACKING, backing);

  inLetters(() => {
    const fade = g.createLinearGradient(fold, 0, end, 0);
    stops.forEach((stop, i) => fade.addColorStop(i / 2, css(stop)));
    g.fillStyle = css(forma);
    g.fillText('Forma', 0, 0);
    g.fillStyle = fade;
    g.fillText('morph', fold, 0);
  });
};

const NAME: readonly Sheet[] = [
  { z: RAYS_Z, lean: LEAN, w: 1.45, h: 1.07, draw(g, p) {
    for (let i = -1; i <= 13; i++) {
      const angle = (i * Math.PI) / 12, reach = lerp(0.98, 0.64, Math.max(0, Math.sin(angle)) ** 1.5);
      cut(g, ray(RAYS_Y, angle, 0.2, (i % 2 ? 0.8 : 1) * reach), i % 2 ? mix(p.mid, p.far, 0.5) : mix(p.near, p.far, 0.35), p, 0.007);
    }
    cut(g, round(0, RAYS_Y, DISC), p.sun, p);
    cut(g, shoal(1.3, 0.1, 0.07), mix(p.far, p.mid, 0.4), p);
  } },
  { z: 0.66, lean: 86, w: NAME_WIDTH, h: 0.72, plain: true, draw: drawName },
];

export const SPREADS: Record<SpreadName, readonly Sheet[]> = { forest: FOREST, sea: SEA, name: NAME };

export function paperColors(ink: InkColors): PaperColors {
  const { dark, stops: [first, middle, last] } = ink, ground = dark ? NIGHT : WHITE;
  const page: Rgb = mix(ground, first, dark ? 0.3 : 0.1);
  return {
    far: mix(first, ground, 0.42), mid: first, near: last, pale: mix(middle, WHITE, 0.45), sun: mix(last, WHITE, 0.3), edge: WHITE,
    cover: mix(last, ground, 0.12),
    pages: { forest: mix(page, first, 0.25), sea: mix(page, first, 0.42), name: page },
    block: mix(page, WHITE, dark ? 0.35 : 0.6),
    shadow: dark ? 0.5 : 0.2,
    ink,
  };
}

/** Page units of a sheet or a page to canvas pixels. */
const SHEET_PIXELS = 640, PRINT_PIXELS = 1024 / PAGE_WIDTH;

function clean(canvas: HTMLCanvasElement, width: number, height: number): CanvasRenderingContext2D {
  // A new size also clears the canvas and resets its state.
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  const g = canvas.getContext('2d');
  if (!g) throw new Error('No 2D canvas');
  return g;
}

export function paintSheet(canvas: HTMLCanvasElement, { w, h, draw }: Sheet, paper: PaperColors) {
  const g = clean(canvas, w * 2 * SHEET_PIXELS, h * SHEET_PIXELS);
  g.setTransform(SHEET_PIXELS, 0, 0, -SHEET_PIXELS, canvas.width / 2, canvas.height);
  draw(g, paper);
}

/** The sea's two pages have ripples printed on them, around the waves. The fold is at the left. */
export function paintRipples(canvas: HTMLCanvasElement, { pages, pale, ink }: PaperColors) {
  const g = clean(canvas, PAGE_WIDTH * PRINT_PIXELS, PAGE_DEPTH * PRINT_PIXELS);
  g.fillStyle = css(pages.sea);
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.scale(PRINT_PIXELS, PRINT_PIXELS);
  g.strokeStyle = css(mix(pages.sea, pale, ink.dark ? 0.45 : 0.7));
  g.lineWidth = 0.014;
  g.lineCap = g.lineJoin = 'round';
  for (const [x, y, count] of [[0.3, 1.93, 3], [0.95, 1.9, 2], [1.3, 1.62, 2], [0.5, 1.68, 2], [1.36, 1.2, 2], [1.4, 0.8, 1], [1.32, 0.4, 2]]) {
    g.beginPath();
    for (let i = 0; i <= count * 20; i++) g.lineTo(x + (i / 20) * 0.13 - count * 0.065, y - 0.03 * (1 - Math.abs(Math.sin((i * Math.PI) / 20)) ** 0.7));
    g.stroke();
  }
}

/** The cover has a frame and three sparks. */
export function paintCover(canvas: HTMLCanvasElement, { cover, ink }: PaperColors) {
  const g = clean(canvas, PAGE_WIDTH * PRINT_PIXELS, PAGE_DEPTH * PRINT_PIXELS), { width, height } = canvas;
  g.fillStyle = css(cover);
  g.fillRect(0, 0, width, height);
  g.strokeStyle = g.fillStyle = css(mix(ink.stops[1], WHITE, 0.6));
  g.lineWidth = 12;
  g.beginPath();
  g.roundRect(70, 60, width - 130, height - 120, 40);
  g.stroke();
  for (const [x, y, r] of [[width / 2, height / 2, 230], [width * 0.72, height * 0.27, 80], [width * 0.3, height * 0.72, 60]]) {
    g.beginPath();
    g.moveTo(x, y - r);
    for (const [cx, cy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) g.quadraticCurveTo(x, y, x + cx * r, y + cy * r);
    g.fill();
  }
}
