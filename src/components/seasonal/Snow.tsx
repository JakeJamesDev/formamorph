import { useEffect, useRef } from 'react';
import {
  MAX_CRYSTALS, MAX_FLAKES, crystalCount, driftHeight, flakeCount, sceneDepth,
  type DriftSide, type View,
} from './snowDepth';
import { crystalPath, randomCrystal, type SpinningCrystal } from '@/lib/snowCrystal';
import { sceneScale } from './sceneScale';
import { seeded } from './seeded';

interface SnowProps {
  /** The day's snow depth, 0 to 1. */
  depth: number;
  motion: boolean;
}

/** Pixels between the samples a drift's outline is drawn through. */
const DRIFT_STEP = 4;

const CANVAS_CLASS ='absolute inset-0 h-full w-full';
/** The soft shadow under the drifts. */
const SNOW_SHADOW = 'rgba(0, 0, 0, 0.3)';
/** The snow's color rides on a color property so the browser resolves the token; the canvas has no border. */
const SNOW_COLORS = { borderColor: 'var(--season-snow)' };

/** Fills the current path with snow. */
function paintSnow(ctx: CanvasRenderingContext2D, snow: string) {
  ctx.fillStyle = snow;
  ctx.fill();
}

/** Sizes the canvas to the window at device resolution, and returns the window's size in CSS pixels. */
function fit(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): View {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(width * dpr);
  const h = Math.round(height * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return { width, height };
}

function paintDrift(ctx: CanvasRenderingContext2D, paint: string, side: DriftSide, view: View, depth: number) {
  const scale = sceneScale(view);
  const x = (d: number) => (side === 'left' ? d : view.width - d);
  ctx.beginPath();
  ctx.moveTo(x(0), view.height);
  for (let d = 0; ; d += DRIFT_STEP) {
    const h = driftHeight(side, d, depth, scale);
    ctx.lineTo(x(d), view.height - h);
    if (h === 0) break;
  }
  ctx.closePath();
  paintSnow(ctx, paint);
}

/** One drift in each bottom corner, in the back layer. With motion they grow while the snow settles. */
export function Drifts({ depth, motion }: SnowProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let raf = 0;
    /** Draws the drifts; true once they reach the day's depth. */
    const draw = () => {
      const view = fit(canvas, ctx);
      const amount = sceneDepth(depth, motion);
      const paint = getComputedStyle(canvas).borderColor;
      ctx.shadowColor = SNOW_SHADOW;
      ctx.shadowBlur = 8;
      paintDrift(ctx, paint, 'left', view, amount);
      paintDrift(ctx, paint, 'right', view, amount);
      return amount >= depth;
    };
    const redraw = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (!draw() && document.visibilityState === 'visible') raf = requestAnimationFrame(redraw);
    };
    redraw();
    window.addEventListener('resize', redraw);
    document.addEventListener('visibilitychange', redraw);
    // A theme or mode switch changes the snow color, and the canvas holds the old one.
    const theme = new MutationObserver(redraw);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', redraw);
      document.removeEventListener('visibilitychange', redraw);
      theme.disconnect();
    };
  }, [depth, motion]);
  return <canvas ref={ref} data-season-drifts="" className={CANVAS_CLASS} style={SNOW_COLORS} />;
}

/** The slowest flake's fall, in CSS pixels a second. */
const FLAKE_MIN_SPEED = 22;

interface Flake { x: number; y: number; r: number; speed: number; phase: number; alpha: number }

function makeFlakes(): Flake[] {
  const random = seeded(7);
  return Array.from({ length: MAX_FLAKES }, () => ({
    x: random(), y: random(), r: 1 + random() * 2.2, speed: FLAKE_MIN_SPEED + random() * 38, phase: random() * Math.PI * 2, alpha: 0.45 + random() * 0.5,
  }));
}

interface MenuCrystal extends Flake, SpinningCrystal {}

/** Crystals fall at a share of the slowest flake's speed, so every crystal is slower than every flake. */
function makeCrystals(): MenuCrystal[] {
  // A seed of its own, so the flakes' positions do not depend on the crystals.
  const random = seeded(11);
  return Array.from({ length: MAX_CRYSTALS }, () => ({
    x: random(), y: random(), speed: FLAKE_MIN_SPEED * (0.55 + random() * 0.35), phase: random() * Math.PI * 2, alpha: 0.7 + random() * 0.25,
    ...randomCrystal(random),
  }));
}

/**
 * The falling snow, on one canvas in the front layer. A frame loop runs while the document is visible.
 * The still scene has no flakes, so it renders nothing.
 */
export function Snowfall({ motion }: { motion: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!motion || !canvas || !ctx) return;
    const flakes = makeFlakes();
    const crystals = makeCrystals();
    let raf = 0;
    let last = 0;
    let time = 0;

    const draw = () => {
      const view = fit(canvas, ctx);
      // Read each frame, so a theme or mode switch recolors the flakes at once.
      const color = getComputedStyle(canvas).color;
      ctx.fillStyle = color;
      const flakesShown = flakeCount(view.width);
      for (let i = 0; i < flakesShown; i++) {
        const f = flakes[i];
        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(f.x * view.width + Math.sin(f.phase + time * 0.7) * 14, f.y * view.height, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.lineCap = 'round';
      const crystalsShown = crystalCount(view.width);
      for (let i = 0; i < crystalsShown; i++) {
        const c = crystals[i];
        ctx.globalAlpha = c.alpha;
        ctx.beginPath();
        crystalPath(ctx, c.x * view.width + Math.sin(c.phase + time * 0.5) * 22, c.y * view.height, c);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    const frame = (now: number) => {
      // A long gap (a stalled tab, a slow device) moves the snow one short step, not a jump.
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      time += dt;
      const height = window.innerHeight;
      for (const f of flakes) {
        f.y += (f.speed * dt) / height;
        if (f.y > 1.02) f.y = -0.02;
      }
      for (const c of crystals) {
        c.y += (c.speed * dt) / height;
        c.angle += c.spin * dt;
        if (c.y > 1.02) c.y = -0.02;
      }
      draw();
      raf = requestAnimationFrame(frame);
    };

    const onVisibility = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      if (document.visibilityState === 'visible') raf = requestAnimationFrame(frame);
    };

    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [motion]);
  if (!motion) return null;
  return <canvas ref={ref} data-season-snowfall="" className={CANVAS_CLASS} style={{ color: 'var(--season-flake)' }} />;
}
