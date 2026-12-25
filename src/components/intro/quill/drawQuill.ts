import { lerp } from '../easing';
import { css, mix, NIGHT, WHITE, type Rgb } from './color';
import type { InkColors } from './inkStage';

type Point = [number, number];

export interface QuillPose {
  /** The nib's tip on the page. */
  x: number;
  y: number;
  /** Radians the feather leans from upright. */
  lean: number;
  /** How far the feather curves, by its drag through the air. */
  bend: number;
  /** Height over the page. */
  lift: number;
  /** How far the nib's tines spread, 0 to 1. */
  press: number;
}

/** From the nib to the feather's tip. */
const LENGTH = 610;
/** Points along the shaft. */
const N = 160;
/** Where the barbs start, as a share of the length, and as a point on the shaft. */
const FROM = 0.27, FIRST = Math.floor(FROM * N);
/** Clean slits along the barbs: the point, the side, and the depth. */
const SLITS = [[0.47, 1, 0.5], [0.66, 1, 0.34], [0.83, 1, 0.55], [0.58, -1, 0.5], [0.77, -1, 0.4]].map(([at, side, depth]) => ({ at: Math.round(at * N), side, depth }));
const SIDES = [1, -1];

/** The barbs' reach from the shaft on one side. */
const reach = (u: number, side: number) => {
  if (u <= FROM) return 0;
  const v = (u - FROM) / (1 - FROM), rise = Math.min(1, v / 0.42), swell = rise * rise * (3 - 2 * rise);
  return swell * Math.sqrt(1 - Math.max(0, (v - 0.42) / 0.58) ** 1.7) ** 1.25 * (side > 0 ? 50 : 29);
};

/** A steel nib in its own frame: the tip at 0, 0 and the holder up the negative y. */
function drawNib(g: CanvasRenderingContext2D, metal: Rgb, press: number, ink: Rgb) {
  const length = 44, wide = 7.4, open = 0.7 + press * 2.4;
  const shine = g.createLinearGradient(-wide, 0, wide, 0);
  shine.addColorStop(0, css(mix(metal, NIGHT, 0.5)));
  shine.addColorStop(0.42, css(mix(metal, WHITE, 0.6)));
  shine.addColorStop(0.58, css(metal));
  shine.addColorStop(1, css(mix(metal, NIGHT, 0.35)));
  for (const side of SIDES) {
    g.save();
    g.beginPath();
    g.moveTo(open * side, 0);
    g.bezierCurveTo(wide * 0.3 * side, -length * 0.3, wide * side, -length * 0.42, wide * side, -length * 0.68);
    g.quadraticCurveTo(wide * 0.98 * side, -length * 0.86, wide * 0.72 * side, -length);
    g.lineTo(0, -length);
    g.lineTo(0, -length * 0.56);
    g.closePath();
    g.fillStyle = shine;
    g.fill();
    g.clip();
    g.beginPath();
    g.moveTo(-wide, 4);
    g.lineTo(wide, 4);
    g.lineTo(wide, -length * 0.2);
    g.quadraticCurveTo(0, -length * 0.36, -wide, -length * 0.2);
    g.fillStyle = css(ink);
    g.fill();
    g.restore();
  }
  // The slit, and the hole it ends in.
  g.beginPath(); g.moveTo(0, -length * 0.1); g.lineTo(0, -length * 0.56);
  g.strokeStyle = css(NIGHT, 0.75); g.lineWidth = 1.2; g.stroke();
  g.beginPath(); g.arc(0, -length * 0.58, wide * 0.17, 0, 7);
  g.fillStyle = css(NIGHT, 0.85); g.fill();
}

/** A smooth plume on a metal nib: pale at the base, dipped in the logo colors at the tip. */
export function drawQuill(g: CanvasRenderingContext2D, colors: InkColors, pose: QuillPose) {
  const { stops, forma, dark } = colors;
  const cos = Math.cos(pose.lean), sin = Math.sin(pose.lean);
  const shaft = Array.from({ length: N + 1 }, (_, i): Point => {
    // One long curve that falls away at the tip.
    const u = i / N, x = pose.bend * u ** 2 * 130 + u ** 2.6 * 120 - Math.sin(u * Math.PI) * 20, y = -u * LENGTH + u ** 3 * 34;
    return [pose.x + x * cos - y * sin, pose.y - pose.lift * 0.9 + x * sin + y * cos];
  });
  const heading = shaft.map((_, i): Point => {
    const a = shaft[Math.max(0, i - 1)], b = shaft[Math.min(N, i + 1)], length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  });
  /** A point on one barb: `f` is 0 at the shaft and 1 at the feather's edge. */
  const barb = (i: number, side: number, f: number, grow = 0): Point => {
    const k = Math.min(N, Math.max(0, i)), w = reach(k / N, side) + grow, [dx, dy] = heading[k], [x, y] = shaft[k];
    return [x + dy * w * side * f + dx * w * 1.05 * f * f, y - dx * w * side * f + dy * w * 1.05 * f * f];
  };
  const outline = (grow = 0, shift?: (i: number) => Point) => {
    g.beginPath();
    const put = ([x, y]: Point, i: number) => { const [mx, my] = shift?.(i) ?? [0, 0]; g.lineTo(x + mx, y + my); };
    for (const side of SIDES) for (let k = FIRST; k <= N; k++) {
      const i = side > 0 ? k : N - (k - FIRST);
      put(barb(i, side, 1, grow), i);
      const slit = grow ? undefined : SLITS.find((s) => s.side === side && s.at === i);
      if (slit) { put(barb(i + side, side, 1 - slit.depth), i); put(barb(i + side * 3, side, 1), i); }
    }
    g.closePath();
  };
  const pale = dark ? mix(forma, stops[0], 0.06) : mix(WHITE, stops[0], 0.14);
  const middle = mix(pale, stops[0], dark ? 0.62 : 0.55), tip = mix(stops[1], stops[0], 0.25);

  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';

  // A soft shadow that slides away and thins with height.
  const thin = 1 + pose.lift * 0.008;
  const cast = (i: number): Point => { const height = (i / N) * 58 + pose.lift; return [height * 0.5, height * 0.9]; };
  for (let k = 0; k < 4; k++) {
    outline(0.5 + k * 3.5, cast);
    g.fillStyle = css([0, 0, 0], (dark ? 0.12 : 0.036) / thin);
    g.fill();
    g.beginPath();
    for (let i = 0; i <= FROM * N - 1; i += 2) { const [mx, my] = cast(i); g.lineTo(shaft[i][0] + mx, shaft[i][1] + my); }
    g.lineWidth = 5 + k * 3;
    g.strokeStyle = css([0, 0, 0], (dark ? 0.1 : 0.03) / thin);
    g.stroke();
  }

  const fill = g.createLinearGradient(...shaft[Math.round(N * FROM)], ...shaft[N]);
  fill.addColorStop(0, css(pale));
  fill.addColorStop(0.42, css(mix(pale, middle, 0.3)));
  fill.addColorStop(0.74, css(middle));
  fill.addColorStop(1, css(tip));
  outline();
  g.fillStyle = fill;
  g.fill();

  g.save();
  g.clip();
  // The narrow side turns away from the light.
  g.beginPath();
  for (let i = FIRST; i <= N; i += 2) g.lineTo(...shaft[i]);
  for (let i = N; i >= FROM * N; i -= 2) g.lineTo(...barb(i, -1, 1, 4));
  g.closePath();
  g.fillStyle = css(mix(stops[0], NIGHT, 0.6), dark ? 0.3 : 0.22);
  g.fill();
  // Even barbs, with a wider soft fold every few. One path per kind keeps the paint cheap.
  for (const fold of [false, true]) {
    g.beginPath();
    for (const side of SIDES) for (let i = FIRST; i <= N; i++) {
      if (fold ? i % 9 !== 0 : i % 2 !== 1) continue;
      g.moveTo(...barb(i, side, 0, 2));
      for (let f = 0.25; f <= 1; f += 0.25) g.lineTo(...barb(i, side, f, 2));
    }
    g.strokeStyle = fold ? css(mix(stops[0], NIGHT, 0.5), 0.2) : css(WHITE, 0.16);
    g.lineWidth = fold ? 2.4 : 1;
    g.stroke();
  }
  g.restore();

  // The shaft: one tapering ivory line with a lit edge.
  const drawShaft = (from: number, to: number, color: Rgb, shift: number) => {
    const edge = (i: number, side: number) => {
      const [dx, dy] = heading[i], off = shift * (1 - i / N) + (side * lerp(from, to, (i / N) ** 0.8)) / 2;
      g.lineTo(shaft[i][0] + dy * off, shaft[i][1] - dx * off);
    };
    const base = Math.round(0.07 * N);
    g.beginPath();
    for (let i = base; i < N - 1; i++) edge(i, 1);
    for (let i = N - 2; i >= base; i--) edge(i, -1);
    g.closePath();
    g.fillStyle = css(color);
    g.fill();
  };
  drawShaft(9.5, 1, mix(pale, NIGHT, 0.55), 0);
  drawShaft(7.4, 0.5, mix(pale, WHITE, 0.45), -0.6);

  // The nib in its small ferrule.
  const metal = mix([0.86, 0.72, 0.45], stops[0], 0.16);
  g.translate(...shaft[0]);
  g.rotate(Math.atan2(heading[4][1], heading[4][0]) + Math.PI / 2);
  drawNib(g, metal, pose.press, forma);
  const band = g.createLinearGradient(-7, 0, 7, 0);
  band.addColorStop(0, css(mix(metal, NIGHT, 0.6)));
  band.addColorStop(0.4, css(mix(metal, WHITE, 0.55)));
  band.addColorStop(1, css(mix(metal, NIGHT, 0.45)));
  g.beginPath(); g.roundRect(-6.6, -66, 13.2, 25, 3); g.fillStyle = band; g.fill();
  g.fillStyle = css(NIGHT, 0.4);
  g.fillRect(-6.6, -60, 13.2, 1.6);
  g.fillRect(-6.6, -49, 13.2, 1.6);
  g.restore();
}
