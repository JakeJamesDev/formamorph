import { clamp01, lerp } from '../easing';
import { css, mix, WHITE, type Rgb } from './color';
import type { InkColors } from './inkStage';

export interface BottlePose {
  /** The middle of the foot on the page. */
  x: number;
  y: number;
  /** Radians: 0 upright, a quarter turn on its side. */
  tilt: number;
  /** The way it falls. */
  way: number;
  /** How full it is, 0 to 1. */
  level: number;
  /** Radians turned about its own axis, once it lies down. */
  roll: number;
}

const FOOT = 80, HEIGHT = 158;
/** Glyph units per bottle unit. */
const SIZE = 0.95;
/** The rolling radius on the page. */
export const BOTTLE_RADIUS = FOOT * SIZE;
/** From the foot's middle, standing, to the bottle's middle, lying. */
export const BOTTLE_MIDDLE = 159 * SIZE;

const radiusAt = (z: number) => {
  if (z < 92) return FOOT;
  if (z < 116) return lerp(FOOT, 38, Math.sin(((z - 92) / 24) * (Math.PI / 2)));
  return z < 140 ? 38 : 48;
};
/** Where a height up the bottle lands on the page, along the way it falls. It tips over the edge of its foot. */
const reachOf = (tilt: number, z: number) => FOOT * (1 - Math.cos(tilt)) + z * Math.sin(tilt);

/** The middle of the bottle's mouth on the page. */
export const bottleMouth = ({ x, y, tilt, way }: Pick<BottlePose, 'x' | 'y' | 'tilt' | 'way'>): [number, number] => {
  const d = reachOf(tilt, HEIGHT) * SIZE;
  return [x + Math.cos(way) * d, y + Math.sin(way) * d];
};

/** The ink bottle, seen from above like the page. */
export function drawBottle(g: CanvasRenderingContext2D, colors: InkColors, { x, y, tilt, way, level, roll }: BottlePose) {
  const { stops, dark, center } = colors;
  const sin = Math.sin(tilt), cos = Math.max(0.02, Math.cos(tilt)), lying = clamp01((sin - 0.6) * 4), full = level > 0.02;
  const glass = mix(center, dark ? WHITE : stops[0], dark ? 0.15 : 0.13);
  const rim = mix(glass, dark ? WHITE : [0.1, 0.05, 0.2], dark ? 0.42 : 0.4);
  const at = (z: number) => reachOf(tilt, z);
  const disc = (z: number, r: number) => { g.beginPath(); g.ellipse(at(z), 0, r * cos, r, 0, 0, Math.PI * 2); };
  const side = (from: number, to: number, k: number) => {
    g.beginPath();
    for (let z = from; z <= to; z += 4) g.lineTo(at(z), radiusAt(z) * k);
    for (let z = to; z >= from; z -= 4) g.lineTo(at(z), -radiusAt(z) * k);
    g.closePath();
  };
  const paint = (fill: string | CanvasGradient) => { g.fillStyle = fill; g.fill(); };
  const line = (color: string, width: number) => { g.strokeStyle = color; g.lineWidth = width; g.stroke(); };

  g.save();
  g.translate(x, y);
  g.scale(SIZE, SIZE);
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    g.ellipse(16 + Math.cos(way) * at(70), 26 + Math.sin(way) * at(70), 86 + k * 7 + 30 * sin, 82 + k * 7, way, 0, 7);
    paint(css([0, 0, 0], dark ? 0.12 : 0.035));
  }
  g.rotate(way);
  g.lineJoin = 'round';
  const ink = g.createLinearGradient(-FOOT, -FOOT, FOOT, FOOT);
  stops.forEach((stop, i) => ink.addColorStop(i / 2, css(stop)));

  // Foot, wall, shoulder, neck, lip: far to near.
  disc(0, FOOT); paint(css(glass)); line(css(rim, 0.9), 3);
  if (full) { g.globalAlpha = 0.75; disc(3, FOOT * 0.9); paint(ink); g.globalAlpha = 1; }
  if (sin > 0.03) {
    side(0, HEIGHT, 1); paint(css(glass, 0.86)); line(css(rim, 0.9), 3);
    if (full) { side(6, lerp(10, 112, clamp01(level)), 0.88); paint(ink); }
    if (lying > 0) drawWall(g, colors, rim, roll, lying, at);
    g.beginPath(); g.moveTo(at(14), -FOOT * 0.62); g.lineTo(at(84), -FOOT * 0.62);
    g.lineCap = 'round'; line(css(WHITE, 0.38), 7);
  }
  disc(92, FOOT); paint(css(glass, sin > 0.03 ? 0.25 : 0.55)); line(css(rim, 0.9), 3);
  if (cos > 0.5) {
    // Light catches the shoulder. It stays put on the page, whichever way the bottle points.
    g.save();
    g.rotate(-way);
    g.lineCap = 'round';
    const cx = at(92) * Math.cos(way), cy = at(92) * Math.sin(way);
    g.beginPath(); g.arc(cx, cy, 65, 3.5, 4.5); line(css(WHITE, 0.5), 7);
    g.beginPath(); g.arc(cx, cy, 66, 0.5, 0.95); line(css(WHITE, 0.2), 5);
    g.restore();
  }
  disc(140, 49); paint(css(mix(glass, rim, 0.45))); line(css(rim), 3);
  disc(HEIGHT, 48); paint(css(mix(glass, rim, 0.65))); line(css(rim), 3);
  disc(HEIGHT, 36); paint(css(mix(colors.edge, [0, 0, 0], dark ? 0.4 : 0.75)));
  if (full) {
    g.clip();
    g.beginPath(); g.ellipse(at(HEIGHT) - 12 * sin, 0, 33 * cos + 2, 33, 0, 0, 7); paint(ink);
    g.rotate(-way);
    g.beginPath(); g.ellipse(-12, -14, 9, 4, -0.7, 0, 7); paint(css(WHITE, 0.6 * cos));
  }
  g.restore();
}

/** Molded ribs and a paper label turn with the glass, which is what makes the roll read. */
function drawWall(g: CanvasRenderingContext2D, { stops, forma, dark }: InkColors, rim: Rgb, roll: number, shown: number, at: (z: number) => number) {
  for (let k = 0; k < 10; k++) {
    const angle = roll + (k * Math.PI) / 5, facing = Math.cos(angle);
    if (facing <= 0.05) continue;
    g.beginPath();
    g.moveTo(at(5), Math.sin(angle) * FOOT);
    g.lineTo(at(90), Math.sin(angle) * FOOT);
    g.strokeStyle = css(rim, 0.75 * facing * shown);
    g.lineWidth = 2.5;
    g.stroke();
  }
  /** Paints a band `spread` radians wide, where it faces up. */
  const wrap = (spread: number, from: number, to: number, color: string) => {
    const seen: number[] = [];
    for (let i = 0; i <= 24; i++) {
      const angle = roll - spread + (i / 12) * spread;
      if (Math.cos(angle) > 0) seen.push(Math.sin(angle) * FOOT);
    }
    if (seen.length < 2) return;
    const top = Math.min(...seen);
    g.fillStyle = color;
    g.fillRect(at(from), top, at(to) - at(from), Math.max(...seen) - top);
  };
  wrap(0.85, 20, 78, css(dark ? mix(forma, stops[0], 0.12) : mix(WHITE, stops[0], 0.1), 0.94 * shown));
  wrap(0.5, 34, 42, css(stops[0], 0.85 * shown));
  wrap(0.5, 52, 64, css(stops[0], 0.85 * shown));
}
