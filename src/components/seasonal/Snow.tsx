import { useEffect, useRef } from 'react';
import {
  MAX_FLAKES, SEASON_CAP_ATTR, capThickness, driftHeight, flakeCount, sceneDepth,
  type DriftSide, type View,
} from './snowDepth';
import { sceneScale } from './sceneScale';

interface SnowProps {
  /** The day's snow depth, 0 to 1. */
  depth: number;
  motion: boolean;
}

/** Pixels between the samples a drift's outline is drawn through. */
const DRIFT_STEP = 4;
/** Pixels between the bumps of a cap. */
const CAP_BUMP = 44;
const SCROLL_VIEWPORT = '[data-radix-scroll-area-viewport]';

const SLIDE_EVENTS = ['transitionrun', 'transitionend', 'transitioncancel'] as const;
/** Transition properties that move or resize an element. */
const GEOMETRY = /transform|translate|scale|rotate|width|height|top|bottom|left|right|inset|margin|padding|grid|flex|gap/;

const CANVAS_CLASS ='absolute inset-0 h-full w-full';
/** The soft shadow under drifts and caps. */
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

/** A seeded generator in [0, 1), so the flakes and caps look the same on every visit. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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

interface Flake { x: number; y: number; r: number; speed: number; phase: number; alpha: number }

function makeFlakes(): Flake[] {
  const random = seeded(7);
  return Array.from({ length: MAX_FLAKES }, () => ({
    x: random(), y: random(), r: 1 + random() * 2.2, speed: 22 + random() * 38, phase: random() * Math.PI * 2, alpha: 0.45 + random() * 0.5,
  }));
}

/** A capped surface as last measured: its rect, and the visible area of the list it scrolls in. */
interface CapSite { rect: DOMRect; list: DOMRect | null; scrollTop: number; seed: number }

/**
 * The surfaces that carry the cap marker and can wear a cap now. A surface inside a scroll list
 * qualifies only while its top edge is in the list's visible area.
 */
function measureCaps(seedOf: (surface: Element) => number): CapSite[] {
  const sites: CapSite[] = [];
  for (const surface of document.querySelectorAll(`[${SEASON_CAP_ATTR}]`)) {
    const rect = surface.getBoundingClientRect();
    if (rect.width < 40) continue;
    const viewport = surface.closest(SCROLL_VIEWPORT);
    const list = viewport?.getBoundingClientRect() ?? null;
    // Half a pixel of slack for a fractional layout.
    if (list && (rect.top < list.top - 0.5 || rect.top > list.bottom)) continue;
    sites.push({ rect, list, scrollTop: viewport?.scrollTop ?? 0, seed: seedOf(surface) });
  }
  return sites;
}

/** An uneven cap along the top edge of `rect`, its bumps fixed by `seed`. */
function paintCap(ctx: CanvasRenderingContext2D, paint: string, rect: DOMRect, seed: number, thickness: number) {
  const x0 = rect.left + 5;
  const x1 = rect.right - 5;
  const top = rect.top + 2;
  const bumps = Math.max(3, Math.round((x1 - x0) / CAP_BUMP));
  const random = seeded(seed * 97 + 3);
  const points: [number, number][] = [[x0, top]];
  for (let i = 1; i < bumps; i++) points.push([x0 + ((x1 - x0) * i) / bumps, rect.top - thickness * (0.45 + 0.55 * random())]);
  points.push([x1, top]);
  ctx.beginPath();
  ctx.moveTo(x0, top);
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  ctx.lineTo(x1, top);
  ctx.quadraticCurveTo((x0 + x1) / 2, top + 1.5, x0, top);
  paintSnow(ctx, paint);
}

/** The caps. One paints above its list only into room the list has not scrolled away, so an unscrolled first row keeps its cap. */
function paintCaps(ctx: CanvasRenderingContext2D, paint: string, sites: CapSite[], depth: number) {
  const thickness = capThickness(depth);
  ctx.save();
  ctx.shadowColor = SNOW_SHADOW;
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1;
  for (const { rect, list, scrollTop, seed } of sites) {
    ctx.save();
    if (list) {
      const room = Math.max(0, thickness - scrollTop);
      ctx.beginPath();
      ctx.rect(list.left, list.top - room, list.width, list.height + room);
      ctx.clip();
    }
    paintCap(ctx, paint, rect, seed, thickness);
    ctx.restore();
  }
  ctx.restore();
}

/**
 * The falling snow and the caps, on one canvas in the front layer. The caps are measured when the
 * layout may have moved, and per frame only while a surface slides. With motion a frame loop runs while
 * the document is visible; the still scene has no flakes and redraws once per layout change.
 */
export function Snowfall({ depth, motion }: SnowProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    // Each surface keeps its own bumps for as long as it is on screen.
    const seeds = new WeakMap<Element, number>();
    let nextSeed = 1;
    const seedOf = (surface: Element) => {
      let seed = seeds.get(surface);
      if (seed === undefined) seeds.set(surface, (seed = nextSeed++));
      return seed;
    };
    const flakes = makeFlakes();
    let sites: CapSite[] = [];
    let paint = '';
    let flakeColor = '';
    let stale = false;
    let raf = 0;
    let last = 0;
    let time = 0;

    const measure = () => {
      sites = measureCaps(seedOf);
      const style = getComputedStyle(canvas);
      paint = style.borderColor;
      flakeColor = style.color;
    };

    const draw = () => {
      const view = fit(canvas, ctx);
      paintCaps(ctx, paint, sites, sceneDepth(depth, motion));
      if (!motion) return;
      ctx.fillStyle = flakeColor;
      const count = flakeCount(view.width);
      for (let i = 0; i < count; i++) {
        const f = flakes[i];
        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(f.x * view.width + Math.sin(f.phase + time * 0.7) * 14, f.y * view.height, f.r, 0, Math.PI * 2);
        ctx.fill();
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
      if (stale || sliding()) { stale = false; measure(); }
      draw();
      raf = requestAnimationFrame(frame);
    };

    // Elements in a transition that moves or resizes them. Their rects change every frame with no DOM change.
    const moving = new Map<Element, number>();
    const sliding = () => {
      for (const element of moving.keys()) if (!element.isConnected) moving.delete(element);
      return moving.size > 0;
    };
    const onSlide = (event: Event) => {
      const { target, type } = event;
      if (target instanceof Element && GEOMETRY.test((event as TransitionEvent).propertyName ?? '')) {
        const count = (moving.get(target) ?? 0) + (type === 'transitionrun' ? 1 : -1);
        if (count > 0) moving.set(target, count);
        else moving.delete(target);
      }
      onLayout();
    };

    const onVisibility = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      if (document.visibilityState === 'visible') raf = requestAnimationFrame(frame);
    };

    // With motion the next frame measures; the still scene measures and draws in one frame, however many
    // changes came, and again each frame while a surface slides.
    let still = 0;
    const stillFrame = () => {
      still = 0;
      measure();
      draw();
      if (sliding()) still = requestAnimationFrame(stillFrame);
    };
    const onLayout = () => {
      if (motion) { stale = true; return; }
      still ||= requestAnimationFrame(stillFrame);
    };

    measure();
    draw();
    const passive = { capture: true, passive: true } as const;
    window.addEventListener('resize', onLayout);
    // Scrolls of any list, and the start and end of a transition that slides a surface.
    document.addEventListener('scroll', onLayout, passive);
    for (const type of SLIDE_EVENTS) document.addEventListener(type, onSlide, passive);
    // Tiles that mount, move or restyle after the scene, and a theme switch on the root.
    const observer = new MutationObserver(onLayout);
    observer.observe(document.documentElement, {
      subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', SEASON_CAP_ATTR],
    });
    if (motion) {
      onVisibility();
      document.addEventListener('visibilitychange', onVisibility);
    }
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(still);
      window.removeEventListener('resize', onLayout);
      document.removeEventListener('scroll', onLayout, passive);
      for (const type of SLIDE_EVENTS) document.removeEventListener(type, onSlide, passive);
      if (motion) document.removeEventListener('visibilitychange', onVisibility);
      observer.disconnect();
    };
  }, [depth, motion]);
  return (
    <canvas
      ref={ref}
      data-season-snowfall=""
      className={CANVAS_CLASS}
      style={{ ...SNOW_COLORS, color: 'var(--season-flake)' }}
    />
  );
}
