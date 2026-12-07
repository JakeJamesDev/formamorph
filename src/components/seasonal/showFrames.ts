import { sceneScale } from './sceneScale';
import { seeded } from './seeded';
import type { View } from './snowDepth';

/** The show's length, in seconds. */
export const SHOW_SECONDS = 15;

/** The show's colors in order: gold, warm white, the theme's primary, then pink, blue, green and violet. */
export type ShowColors = readonly string[];

/** The scene tokens the show reads its colors from, in `ShowColors` order; the primary rides on the canvas's `color`. */
export const SHOW_TOKENS = ['--season-gold', '--season-warm', null, '--season-show-pink', '--season-show-blue', '--season-show-green', '--season-show-violet'] as const;

const BURST_COUNT = 10;
const SPARKS = 46;
/** Seconds a rocket climbs before it bursts. */
const RISE = 0.8;
/** Seconds a burst's sparks live. */
const BURST_LIFE = 2.4;

const BURSTS = (() => {
  const random = seeded(2027);
  return Array.from({ length: BURST_COUNT }, (_, i) => ({
    at: 0.9 + i * 1.1 + random() * 0.5,
    x: 0.12 + random() * 0.76,
    y: 0.12 + random() * 0.3,
    size: 0.7 + random() * 0.6,
    colorIndex: i,
    sparks: Array.from({ length: SPARKS }, () => ({ angle: random() * Math.PI * 2, speed: 0.5 + random() * 0.5 })),
  }));
})();

const playing = (t: number) => t >= 0 && t < SHOW_SECONDS;

/** Draws the fireworks `t` seconds into the show: rockets climb from near the bottom edge and burst into falling sparks. */
export function drawFireworks(ctx: CanvasRenderingContext2D, view: View, t: number, colors: ShowColors) {
  if (!playing(t)) return;
  const scale = sceneScale(view);
  ctx.lineCap = 'round';
  ctx.shadowBlur = 8;
  for (const burst of BURSTS) {
    const age = t - burst.at;
    if (age <= -RISE || age >= BURST_LIFE) continue;
    const color = colors[burst.colorIndex % colors.length];
    const cx = burst.x * view.width;
    const cy = burst.y * view.height;
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    if (age < 0) {
      const from = view.height * 0.92;
      const head = from + (cy - from) * (1 + age / RISE);
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2 * scale;
      ctx.beginPath();
      ctx.moveTo(cx, head + 34 * scale);
      ctx.lineTo(cx, head);
      ctx.stroke();
      continue;
    }
    const radius = 170 * scale * burst.size;
    const reach = (seconds: number) => 1 - Math.exp(-3 * Math.max(0, seconds));
    const fade = (1 - age / BURST_LIFE) ** 2;
    ctx.lineWidth = 2.2 * scale;
    burst.sparks.forEach((spark, i) => {
      // Each spark is a short streak from where it was a moment ago, pulled down as it slows.
      const point = (seconds: number): [number, number] => {
        const distance = radius * spark.speed * reach(seconds);
        return [cx + Math.cos(spark.angle) * distance, cy + Math.sin(spark.angle) * distance + 42 * scale * seconds * seconds];
      };
      const [x1, y1] = point(age - 0.07);
      const [x2, y2] = point(age);
      ctx.globalAlpha = fade * (age > 1 ? 0.6 + 0.4 * Math.sin(age * 30 + i) : 1);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    });
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
}

const CONFETTI_PIECES = 170;
/** The window width that gets every piece; a narrower one gets its share, never under `MIN_CONFETTI_SHARE`. */
const CONFETTI_FULL_WIDTH = 1440;
const MIN_CONFETTI_SHARE = 0.35;
/** Seconds the confetti fades out over at the end of the show. */
const CONFETTI_FADE = 1.5;
/** Pieces start falling across these first seconds, so some still fall when the fade begins. */
const CONFETTI_SPREAD = 9;

const CONFETTI = (() => {
  const random = seeded(31);
  return Array.from({ length: CONFETTI_PIECES }, (_, i) => ({
    x: random(), delay: random() * CONFETTI_SPREAD, speed: 0.18 + random() * 0.2, sway: 10 + random() * 26, phase: random() * Math.PI * 2,
    spin: 1.5 + random() * 4, w: 5 + random() * 4, h: 8 + random() * 6, colorIndex: i,
  }));
})();

/** How many confetti pieces a window `width` wide gets. */
export function confettiCount(width: number): number {
  return Math.round(CONFETTI_PIECES * Math.min(1, Math.max(MIN_CONFETTI_SHARE, width / CONFETTI_FULL_WIDTH)));
}

/** Draws the confetti `t` seconds into the show: pieces fall from the top edge, swaying and flipping. */
export function drawConfetti(ctx: CanvasRenderingContext2D, view: View, t: number, colors: ShowColors) {
  if (!playing(t)) return;
  const fadeOut = Math.min(1, (SHOW_SECONDS - t) / CONFETTI_FADE);
  const count = confettiCount(view.width);
  for (let i = 0; i < count; i++) {
    const piece = CONFETTI[i];
    const age = t - piece.delay;
    if (age < 0) continue;
    const y = (-0.05 + age * piece.speed) * view.height;
    if (y > view.height + 20) continue;
    const x = piece.x * view.width + Math.sin(age * 1.7 + piece.phase) * piece.sway;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(age * piece.spin + piece.phase);
    ctx.scale(1, Math.cos(age * piece.spin * 1.3 + piece.phase));
    ctx.globalAlpha = 0.9 * fadeOut;
    ctx.fillStyle = colors[piece.colorIndex % colors.length];
    ctx.fillRect(-piece.w / 2, -piece.h / 2, piece.w, piece.h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
