import { clamp01, easeIn, easeOut, lerp, smooth, span } from '../easing';
import type { IntroPace } from '../introScene';
import { HERO_TOP, type FormName } from './forms';
import { LiquidStage, type PageMoment } from './liquidStage';
import { formCell, type Shapes } from './shapes';

/** When things happen, in seconds. */
interface Plan {
  /** The drop starts to fall, and lands. */
  fall: number; land: number;
  /** The forms the body tries on. The hero is last, and bursts. */
  forms: FormName[];
  /** The body crouches for its first form. */
  first: number;
  /** One shiver runs through the finished name. */
  shiver: number;
  /** The name bursts, and the menu shows. */
  blow: number; end: number;
}
/** How long the body keeps a form, how long it crouches before the next, and how long the hero winds up to burst. */
const EACH = 1.22, CROUCH = 0.24, WIND_UP = 0.54;
/** A replay skips the castle and the fox, and every part keeps its speed. */
export const PLANS: Record<IntroPace, Plan> = {
  cine: { fall: 0.35, land: 0.85, forms: ['castle', 'fox', 'hero'], first: 1.35, shiver: 8.45, blow: 9.5, end: 10.65 },
  snap: { fall: 0, land: 0.5, forms: ['hero'], first: 0.8, shiver: Infinity, blow: 5.46, end: 6.61 },
};
const lastFormEnds = ({ first, forms }: Plan) => first + EACH * forms.length;
/** The hero bursts. */
const popOf = (plan: Plan) => lastFormEnds(plan) + WIND_UP;

/** How much of the logo's color each form shows, and how far along the gradient it goes. */
const MARBLE: Record<FormName, [amount: number, reach: number]> = { castle: [0.5, 0.1], fox: [0.62, 0.6], hero: [0.76, 1.1] };
/** How far the hero swells, how high its middle is when it bursts, and how wide its gradient runs. */
const SWELL = 1.16, LEAP = -12, HERO_SPAN = 100;
/** How soft the finished name is: its wandering outline, breath, bob, and swell. */
const JELLY = { edge: 8, breathe: 0.018, bob: 3, swell: -0.5 };
const SPRAY = 30;

const TAU = Math.PI * 2;
const ramp = (t: number, a: number, b: number) => smooth(span(t, a, b));
/** 0 at first, then a wobble that rings down to 0. */
const ring = (age: number, hz: number, damp: number) => (age <= 0 ? 0 : Math.exp(-damp * age) * Math.sin(TAU * hz * age));
/** The same "random" number for the same `n`, so every frame is a function of time alone. */
const chance = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
/** How far letter `i` is from the word's middle, 0 to 1. */
const outward = (i: number) => Math.abs(i - 4.5) / 4.5;

/** One piece of the hero, and the drop of a letter it turns into. */
interface Piece { from: { x: number; y: number; r: number }; to: { x: number; y: number; r: number }; letter: number; colored: boolean; shade: number; scatter: number; seed: number }
/** One drop of the bursting name. */
interface Crumb { x: number; y: number; r: number; dx: number; dy: number; shade: number; colored: boolean; seed: number }

/** The shapeshifter's moves, on a page `half` wide and high. */
export function choreograph(stage: LiquidStage, shapes: Shapes) {
  const { letters, shade, beads } = shapes;

  // Both the hero's pieces and the letters' drops go left to right, so nothing crosses.
  const targets = letters.flatMap(({ cell, x, colored }, letter) => beads(cell, 11).map((bead, i) => {
    const seed = letter * 40 + i, at = x + bead.x;
    return { x: at, y: bead.y, r: bead.r, letter, colored, seed, scatter: at * lerp(0.8, 1.04, chance(seed)) + (chance(seed + 0.3) - 0.5) * 90 };
  })).sort((a, b) => a.x - b.x);
  const found = beads(formCell('hero'), targets.length);
  // A piece that touches no other would float beside the body.
  const body = found.filter((a) => found.some((b) => b !== a && Math.hypot(b.x - a.x, b.y - a.y) < b.r + a.r)), whole = body.length;
  for (let i = 0; body.length < targets.length; i++) body.push({ ...body[i % whole], r: body[i % whole].r * 0.7 });
  body.sort((a, b) => a.x - b.x);
  const pieces = targets.map(({ x, y, r, letter, colored, seed, scatter }, i): Piece => ({ from: body[i], to: { x, y, r }, letter, colored, shade: shade(x), scatter, seed }));
  const firstColored = targets.filter((target) => !target.colored).length;
  /** Where the hero's color starts. */
  const seam = (body[firstColored - 1].x + body[firstColored].x) / 2;

  const crumbs = letters.flatMap(({ cell, x, colored }, letter) => beads(cell, 22).map((bead, i): Crumb => {
    const seed = letter * 40 + i, at = x + bead.x, far = Math.hypot(at, bead.y * 2.2) || 1, own = Math.hypot(bead.x, bead.y) || 1, push = lerp(0.55, 1.25, chance(seed));
    return {
      x: at, y: bead.y, r: bead.r, shade: shade(at), colored, seed,
      dx: (at / far) * 340 * push + (bead.x / own) * 70 + (chance(seed + 0.4) - 0.5) * 90,
      dy: ((bead.y * 2.2) / far) * 230 * push + (bead.y / own) * 90 + (chance(seed + 0.7) - 0.5) * 170,
    };
  }));

  /** Bigger on tall narrow screens, where the word itself is small. */
  const tall = () => Math.min(2.2, Math.max(1, stage.half[1] / 430));
  const bodyScale = () => tall() * 1.12;

  /** The hero bursts: its pieces fly out, hang, and pull together as the name. */
  const burst = (t: number, plan: Plan): Pick<PageMoment, 'melt' | 'wobble'> => {
    const age = t - popOf(plan), k = bodyScale(), size = k * SWELL, high = Math.min(k, 1.6), slide = ramp(age, 0.02, 0.3);
    // At first each piece shows the hero's own colors, split line included. The line then slides off the piece.
    const step = (1 - slide) / (HERO_SPAN * size);
    const splitOf = (x: number, r: number, colored: boolean) => {
      const at = (seam - x) * size, off = 2 * r + 6;
      return colored ? Math.min(at, lerp(at, -off, slide)) : Math.max(at, lerp(at, off, slide));
    };
    if (age < 2.6) for (const { from, to, letter, colored, shade: landed, scatter, seed } of pieces) {
      const x0 = from.x * size, y0 = LEAP + from.y * size, small = 1 - clamp01((to.r - 6) / 14);
      const out = easeOut(easeOut(span(age, 0, lerp(1, 0.6, small)))), start = 0.95 + outward(letter) * 0.45 + chance(seed + 0.9) * 0.16;
      const home = span(age, start, start + 0.6), pull = easeIn(home) * 0.55 + smooth(home) * 0.45;
      const x = lerp(x0, scatter, out) + Math.sin(t * 1.6 + seed) * 5 * out;
      const y = lerp(y0, LEAP + (from.y * 0.45 + (chance(seed + 0.6) - 0.5) * 235) * high, out) + Math.cos(t * 1.4 + seed) * 5 * out;
      // It smears along its path while it is fast.
      const fast = (1 - out) * span(age, 0, 0.05) * 0.8 + Math.sin(Math.PI * home) * 0.22;
      const turn = home > 0 ? Math.atan2(to.y - y, to.x - x) : Math.atan2(y - y0, scatter - x0);
      const r = lerp(from.r * size, to.r * 0.98, out) * lerp(1, 0.84, home) * (1 - ramp(age, start + 0.7, start + 0.98));
      stage.drop(lerp(x, to.x, pull), lerp(y, to.y, pull), r, 1 + fast, turn, lerp((from.x - seam) / HERO_SPAN, landed, out), step, splitOf(from.x, r, colored));
    }
    // Small drops fly far and are gone. Each starts inside a piece of the body.
    if (age < 0.75) for (let i = 0; i < SPRAY; i++) {
      const { from, colored } = pieces[Math.floor(((i + chance(i + 0.2)) / SPRAY) * pieces.length)];
      const u = span(age, 0, lerp(0.4, 0.75, chance(i + 0.5))), go = easeOut(u), turn = Math.atan2(from.y, from.x) + (chance(i + 0.4) - 0.5) * 0.7;
      const x = from.x * size + Math.cos(turn) * go * lerp(220, 520, chance(i + 0.8));
      const y = LEAP + from.y * size + Math.sin(turn) * go * lerp(90, 190, chance(i + 0.1)) * high * (turn < 0 ? 0.75 : 1) + go * go * 40;
      const r = Math.min(lerp(9, 5, chance(i + 0.7)) * Math.min(k, 1.7), from.r * size * 0.9) * (1 - u);
      stage.drop(x, y, r, 1 + 0.7 * (1 - go) * span(age, 0, 0.05), turn, (from.x - seam) / HERO_SPAN, step, splitOf(from.x, r, colored));
    }
    // The name braces before it bursts.
    const brace = ramp(t, plan.blow - 0.3, plan.blow);
    if (age > 1) letters.forEach((_, i) => {
      const at = 1.5 + outward(i) * 0.45, come = ramp(age, at, at + 0.34);
      if (come <= 0) return;
      const set = ramp(age, at + 0.3, at + 0.8), shiver = ring(t - plan.shiver - i * 0.055, 2.3, 3.6) * 0.075;
      const squash = ring(age - at - 0.2, 2.8, 5.5) * 0.117 + shiver + set * JELLY.breathe * Math.sin(t * 3.4 + i * 0.9) + brace * 0.03 * Math.sin(t * 46 + i);
      stage.letter(i, set * JELLY.bob * Math.sin(t * 2.6 + i * 0.75) - shiver * 60, 1 + squash, 1 - squash, set * 0.014 * Math.sin(t * 2.1 + i * 1.7), lerp(-26, JELLY.swell, come) + brace * 1.5);
    });
    return {
      melt: age < 1.2 ? lerp(2.5, 7, span(age, 0, 0.14)) : lerp(lerp(7, 10, ramp(age, 1.2, 1.5)), 5, ramp(age, 1.7, 2.6)),
      wobble: JELLY.edge * ramp(age, 1.8, 2.5) * (1 + 0.5 * ramp(t, plan.blow - 0.35, plan.blow)),
    };
  };

  /** The name bursts from its middle outward, and its drops shrink away over the menu. */
  const blow = (age: number) => {
    const high = Math.min(tall(), 1.6);
    for (const { x, y, r, dx, dy, shade: color, colored, seed } of crumbs) {
      const u = span(age, 0, lerp(0.75, 1.1, chance(seed + 0.2))), go = easeOut(u);
      stage.drop(x + dx * go, y + dy * go * high + go * go * 30, (r + 3) * lerp(1, 0.75, span(age, 0, 0.15)) * (1 - u * u),
        1 + (1 - go) * span(age, 0, 0.05) * 0.6, Math.atan2(dy * high, dx), color, 0, LiquidStage.plain(colored));
    }
    return lerp(3.5, 8, span(age, 0, 0.16));
  };

  return {
    /** How far the hero's head reaches above the word's middle. */
    heroTop: () => HERO_TOP * bodyScale() * SWELL - LEAP,

    /** Adds the shapes at second `t`, and returns the page around them. */
    pose(t: number, plan: Plan): PageMoment {
      const k = bodyScale(), ground = 140 * k, ended = lastFormEnds(plan), pop = popOf(plan);
      const moment: PageMoment = { time: t, melt: lerp(14, 9, ramp(t, plan.first, plan.first + 0.3)), wobble: 0, clear: 0, floor: { y: ground + 4, width: 150 * k, dark: 1 }, body: null };
      if (t >= plan.blow) {
        const age = t - plan.blow;
        return { ...moment, melt: blow(age), clear: ramp(age, 0.12, 0.95), floor: { ...moment.floor, dark: 0 } };
      }
      if (t >= pop) return { ...moment, ...burst(t, plan), floor: { ...moment.floor, dark: 0.3 * (1 - span(t, pop, pop + 0.12)) } };

      /** The middle of a form that stands on the ground at height `sy`. */
      const stand = (sy: number) => ground - 115 * k * sy;
      const marble = { amount: 0, reach: 0 };
      plan.forms.forEach((name, i) => {
        const from = plan.first + i * EACH, on = ramp(t, from + CROUCH, from + 0.55), [amount, reach] = MARBLE[name];
        marble.amount = Math.max(marble.amount, on * amount);
        marble.reach = Math.max(marble.reach, on * reach);
      });
      moment.body = { y: ground - 100 * k, size: 0.019 / k, ...marble, sort: 0, split: 0, span: 1 };

      if (t < plan.first) {
        // A drop falls in and lands.
        const u = span(t, plan.fall, plan.land), age = t - plan.land, squash = age > 0 ? -0.42 * Math.exp(-5.5 * age) * Math.cos(TAU * 1.9 * age) : 0.16 * u;
        stage.form(formCell(plan.forms[0]), lerp(-stage.half[1] - 260 * k, 0, u * u) + stand(1 + squash), k * (1 - squash * 0.8), k * (1 + squash), 0);
        moment.floor.dark = span(t, plan.land - 0.25, plan.land);
      } else if (t < ended) {
        const i = Math.min(plan.forms.length - 1, Math.floor((t - plan.first) / EACH)), age = t - plan.first - i * EACH - CROUCH;
        if (age < 0) {
          // It crouches back into a ball.
          const u = smooth(1 + age / CROUCH), sy = lerp(1, 0.58, u);
          stage.form(formCell(plan.forms[Math.max(0, i - 1)]), stand(sy), k * lerp(1, 1.3, u), k * sy, i ? 1 - u : 0);
        } else {
          const settle = Math.exp(-6.5 * age) * Math.cos(TAU * 2.1 * age), breath = Math.sin(t * 3.2) * 0.008, sy = 1 - 0.42 * settle + breath;
          stage.form(formCell(plan.forms[i]), stand(sy), k * (1 + 0.3 * settle - breath), k * sy, easeOut(span(age, 0, 0.2)));
        }
      } else {
        // The hero crouches, springs up, and swells.
        const age = t - ended, low = smooth(span(age, 0, 0.2)) * (1 - span(age, 0.2, 0.27)), up = easeOut(span(age, 0.22, 0.42)), leap = Math.sin(Math.PI * span(age, 0.2, 0.44));
        const puff = easeIn(span(age, 0.34, WIND_UP)), sx = 1 + 0.24 * low - 0.1 * leap + (SWELL - 1) * puff, sy = 1 - 0.36 * low + 0.14 * leap + (SWELL - 1) * puff;
        stage.form(formCell('hero'), lerp(stand(sy), LEAP, up), k * sx, k * sy, 1);
        moment.wobble = puff * 22;
        moment.floor.dark = 1 - up * 0.7;
        // Its colors sort into the split the pieces carry.
        Object.assign(moment.body, { sort: ramp(age, 0.05, 0.42), split: seam * k * sx, span: HERO_SPAN * k * sx });
      }
      return moment;
    },
  };
}
