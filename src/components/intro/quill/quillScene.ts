import { along, clamp01, easeIn, easeOut, lerp, smooth, span } from '../easing';
import { addCanvas, type IntroColors, type IntroLayers, type IntroPace, type IntroScene } from '../introScene';
import { rgbOf } from './color';
import { BOTTLE_MIDDLE, BOTTLE_RADIUS, bottleMouth, drawBottle, type BottlePose } from './drawBottle';
import { drawQuill, type QuillPose } from './drawQuill';
import { InkStage, type InkColors, type PageMoment } from './inkStage';
import { letterFormamorph } from './lettering';

// The story's own seconds. Each pace plays them at its own speed.
/** The pen touches down, starts the underline, and leaves the finished word. */
const LAND = 0.35, UNDERLINE = 2.85, SWEEP = 3.25;
/** The pen clips the bottle, the bottle lies on its side, and "morph" starts to drink the pool. */
const HIT = 3.62, DOWN = 3.9, DRAIN = 4.98, DRY = 6.4;
/** The page opens on the menu. */
const OPEN = 7.05, DONE = 7.95;
/** Ink leaves the mouth the moment the bottle lands. */
const POUR = DOWN - 0.01;
/** The pen has left the screen. */
const GONE = 4.02;

/** Shown seconds against the story's seconds. */
const PACES: Record<IntroPace, readonly (readonly [number, number])[]> = {
  cine: [[0, 0], [0.4, LAND], [4.3, SWEEP], [6.6, DRAIN], [8.3, DRY], [9.6, OPEN], [10.5, DONE]],
  snap: [[0, 0], [0.3, LAND], [2.3, SWEEP], [3.9, DRAIN], [4.8, DRY], [5.3, OPEN], [6, DONE]],
};

/** The way the bottle falls, and how far the knock slides it first. */
const WAY = -1.05, SLIDE = 34;
/** Each splash drop: its angle off the pour, how far it flies, and its size. */
const SPLASH = [[-0.35, 170, 14], [0.25, 230, 9], [0.62, 150, 12], [-0.85, 130, 8], [0.05, 290, 7], [-0.6, 235, 6], [1, 105, 7]];
/** Where the pool settles, over the word. */
const POOL = [120, 30];
/** The page takes this long to show the bottle, so it does not pop onto the paper. */
const PROPS_IN_MS = 250;

type Point = { x: number; y: number };

const word = letterFormamorph();

/** The hand at pen time `p`: the feather leans over empty page, and trails the way it moves. */
const hand = (p: number): QuillPose => {
  const at = (t: number) => word.penAt(Math.min(word.end, Math.max(0, t)));
  const now = at(p), before = at(p - 0.14), after = at(p + 0.08);
  const vx = (after.x - before.x) / 200, vy = (after.y - before.y) / 200;
  return {
    x: now.x, y: now.y,
    lean: 0.98 + Math.max(-0.12, Math.min(0.12, vx * 0.08)) + vy * 0.05,
    bend: -Math.max(-1, Math.min(1, vx * 0.7)) * 0.45,
    lift: now.down ? 0 : 16,
    press: clamp01((now.w - 7) / 18),
  };
};

/** Flies from one pose to another over an arc. */
const fly = (a: QuillPose, b: QuillPose, u: number, arc = 0): QuillPose => ({
  x: lerp(a.x, b.x, u),
  y: lerp(a.y, b.y, u) - Math.sin(Math.PI * u) * arc,
  lean: lerp(a.lean, b.lean, u),
  bend: lerp(a.bend, b.bend, u),
  lift: lerp(a.lift, b.lift, u) + Math.sin(Math.PI * u) * arc * 0.35,
  press: 0,
});

/** Where the bottle stands: right of the middle, low, and clear of the word. */
const footOf = (hy: number): Point => ({ x: 190, y: Math.min(hy - 108, 335) });
const from = ({ x, y }: Point, way: number, distance: number): Point => ({ x: x + Math.cos(way) * distance, y: y + Math.sin(way) * distance });

function quillAt(t: number, [hx, hy]: [number, number], foot: Point): QuillPose | null {
  if (t >= GONE) return null;
  if (t < LAND) return fly({ x: -hx * 0.4, y: -hy - 380, lean: 0.8, bend: 0.8, lift: 180, press: 0 }, hand(0), easeOut(span(t, 0, LAND)), 30);
  if (t < SWEEP) return hand(penTime(t));
  const last = hand(word.end), strike: QuillPose = { x: foot.x - 74, y: foot.y + 34, lean: 0.72, bend: -0.5, lift: 34, press: 0 };
  if (t >= HIT) return fly(strike, { x: hx + 360, y: foot.y - 420, lean: 1.15, bend: -0.7, lift: 190, press: 0 }, span(t, HIT + 0.03, GONE) ** 0.9);
  // Down and across in one swing, fastest at the bottle.
  const v = span(t, SWEEP, HIT) ** 1.7, w = 1 - v, dip = Math.min(hy - 20, foot.y + 95);
  return {
    x: w * w * last.x + 2 * w * v * (last.x + 220) + v * v * strike.x,
    y: w * w * last.y + 2 * w * v * dip + v * v * strike.y,
    lean: lerp(last.lean, strike.lean, smooth(v)),
    bend: lerp(last.bend, strike.bend, v),
    lift: 34 * easeOut(span(t, SWEEP, SWEEP + 0.15)),
    press: 0,
  };
}

/** Struck, it tips onto the word and rocks, then rolls off on its side. The narrow neck makes it roll in a curve. */
function bottleAt(t: number, hx: number, foot: Point): BottlePose | null {
  const fall = span(t, HIT, DOWN), since = t - DOWN;
  const tilt = since < 0 ? 1.5 * (0.35 * fall + 0.65 * fall ** 3) : 1.5 + Math.sin(since * 26) * Math.exp(-since * 11) * 0.1;
  const level = 0.85 * (1 - smooth(span(t, DOWN - 0.08, 4.5)));
  const middle = from(foot, WAY, SLIDE + BOTTLE_MIDDLE);
  const exit = hx - middle.x + 240, bend = Math.max(700, exit * 1.05);
  // It leaves fast, then only loses speed.
  const go = Math.max(0, since - 0.03), rolled = (exit * 1.32 * go * go) / (go + 0.16) / (1 + go * 0.1);
  if (rolled >= exit) return null;
  const way = WAY - rolled / bend;
  const pivot = from(middle, WAY, bend);
  const place = rolled > 0 ? from(from(pivot, way, -bend), way, -BOTTLE_MIDDLE) : from(foot, WAY, SLIDE * easeOut(span(t, HIT, HIT + 0.4)));
  return { ...place, tilt, way, level, roll: 0.5 + rolled / BOTTLE_RADIUS };
}

const penTime = (t: number) => along(t, [[LAND, 0], [UNDERLINE, word.tail], [SWEEP, word.end]]);

function pageAt(t: number, [hx, hy]: [number, number], foot: Point): PageMoment {
  // The pool starts at the mouth and settles toward the word.
  const [mx, my] = bottleMouth({ ...from(foot, WAY, SLIDE), tilt: 1.5, way: WAY }), drift = smooth(span(t, DOWN, 4.6));
  const cover = Math.hypot(hx + 120, hy + 30) * 1.5, burst = easeOut(span(t, POUR, POUR + 0.28));
  return {
    time: t,
    written: penTime(t),
    stage: t < POUR ? 0 : t < DRAIN ? 1 : 2,
    flood: 46 * easeOut(span(t, POUR, POUR + 0.14)) + cover * smooth(span(t, POUR + 0.06, 4.86)) ** 1.25,
    thick: 1500 * (1 - span(t, DRAIN, DRY)) ** 3.1 - 14,
    pool: [lerp(mx, POOL[0], drift), lerp(my, POOL[1], drift)],
    pourWay: WAY,
    open: t < OPEN ? 0 : 8 + (Math.hypot(hx, hy) * 2.2 + 300) * easeIn(span(t, OPEN, DONE - 0.05)) + 120 * span(t, OPEN, DONE),
    drops: SPLASH.map(([angle, distance, size]) => [
      mx + Math.cos(WAY + angle) * distance * burst,
      my + Math.sin(WAY + angle) * distance * burst,
      burst > 0 && t < DRAIN ? size * Math.min(1, burst * 1.6) : 0,
    ]),
  };
}

const inkColorsOf = ({ background, card, foreground, stops, dark }: IntroColors): InkColors => ({
  edge: rgbOf(background), center: rgbOf(card), forma: rgbOf(foreground), stops: [rgbOf(stops[0]), rgbOf(stops[1]), rgbOf(stops[2])], dark,
});

/**
 * A quill writes "Formamorph" and underlines it, then clips the ink bottle on its way out. The spill floods the
 * page around the word, "morph" drinks it, the bottle rolls off, and the page opens on the menu.
 *
 * Every frame is a function of time alone. Throws when the device cannot draw it. `onLost` runs when the device
 * drops the graphics context.
 */
export function createQuillScene(layers: IntroLayers, pace: IntroPace, onLost: () => void): IntroScene {
  const { kicker, kickerText, caret, welcome } = layers;
  const inkCanvas = addCanvas(layers.under), propsCanvas = addCanvas(layers.over);
  let disposed = false;
  const dispose = () => {
    disposed = true;
    inkCanvas.remove();
    propsCanvas.remove();
  };
  const props = propsCanvas.getContext('2d');
  let stage: InkStage;
  try {
    if (!props) throw new Error('No 2D canvas');
    stage = new InkStage(inkCanvas, word);
  } catch (error) {
    dispose();
    throw error;
  }
  inkCanvas.addEventListener('webglcontextlost', () => { if (!disposed) onLost(); });

  let seen: IntroColors | null = null, ink: InkColors;
  const inkColors = (colors: IntroColors) => {
    if (colors !== seen) { seen = colors; ink = inkColorsOf(colors); }
    return ink;
  };
  const showKicker = (opacity: number) => {
    kickerText.textContent = welcome;
    caret.style.opacity = '0';
    // Above the F's top.
    kicker.style.top = `calc(50% - ${190 * stage.scale + 54}px)`;
    kicker.style.opacity = String(opacity * 0.63);
  };
  const drawAt = (t: number, colors: InkColors) => {
    const { half } = stage, foot = footOf(half[1]), k = stage.scale * stage.ratio;
    stage.draw(pageAt(t, half, foot), colors);
    props.setTransform(1, 0, 0, 1, 0, 0);
    props.clearRect(0, 0, propsCanvas.width, propsCanvas.height);
    // A frame with only a clear can leave the last picture on screen, so every frame paints something.
    props.fillStyle = 'rgba(0,0,0,.004)';
    props.fillRect(0, 0, 1, 1);
    props.setTransform(k, 0, 0, k, propsCanvas.width / 2, propsCanvas.height / 2);
    const bottle = bottleAt(t, half[0], foot), quill = quillAt(t, half, foot);
    if (bottle) drawBottle(props, colors, bottle);
    if (quill) drawQuill(props, colors, quill);
  };

  const steps = PACES[pace], length = steps[steps.length - 1][0] * 1000;
  return {
    length,
    paintsPage: true,

    resize(width, height) {
      stage.resize(width, height);
      propsCanvas.width = inkCanvas.width;
      propsCanvas.height = inkCanvas.height;
      if (!seen) stage.warmUp(pageAt(0, stage.half, footOf(stage.half[1])));
    },

    draw(ms, colors) {
      const t = along(ms / 1000, steps);
      drawAt(t, inkColors(colors));
      propsCanvas.style.opacity = String(span(ms, 0, PROPS_IN_MS));
      if (pace === 'cine') showKicker(span(ms, 0, 500) * (1 - span(t, 4, 4.3)));
    },

    drawStill(colors) {
      drawAt((DRY + OPEN) / 2, inkColors(colors));
      if (pace === 'cine') showKicker(1);
    },

    dispose() {
      dispose();
      stage.dispose();
    },
  };
}
