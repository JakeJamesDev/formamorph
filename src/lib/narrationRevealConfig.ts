// The reveal's per-word entrance animation is a set of independent, stackable effects (see
// RevealAnimationDemo): Fade (opacity), Move (translate), Scale (transform scale), Blur (filter).
// They live on orthogonal CSS properties, so any combination composes into a single keyframe
// (sd-reveal / sd-reveal-blur in index.css) driven by CSS vars — GPU-composited, no reflow. With no
// effect enabled the reveal falls back to the smooth character crawl.
import { i18n } from '@/i18n/instance';
import { clamp } from './utils';

export type RevealDirection = 'bottom' | 'top' | 'left' | 'right';
export type RevealScaleMode = 'uniform' | 'axis';

/** All the reveal-animation settings, resolved into one object (see SettingsContext.revealSpec). */
export interface RevealSpec {
  fade: boolean;
  move: boolean;
  moveDirection: RevealDirection;
  moveDistance: number; // em
  scale: boolean;
  scaleMode: RevealScaleMode; // uniform = grow, axis = stretch along one edge
  scaleDirection: RevealDirection; // anchored edge for axis mode
  scaleAmount: number; // start scale
  blur: boolean;
  blurAmount: number; // px
}

export const REVEAL_EASINGS: readonly { readonly label: string; value: string }[] = [
  { get label() { return i18n.t(($) => $.game.narrationRevealConfig.easing.easeOut); }, value: 'cubic-bezier(0.16, 1, 0.3, 1)' },
  { get label() { return i18n.t(($) => $.game.narrationRevealConfig.easing.easeInOut); }, value: 'ease-in-out' },
  { get label() { return i18n.t(($) => $.game.narrationRevealConfig.easing.linear); }, value: 'linear' },
  { get label() { return i18n.t(($) => $.game.narrationRevealConfig.easing.overshoot); }, value: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
  { get label() { return i18n.t(($) => $.game.narrationRevealConfig.easing.soft); }, value: 'ease' },
];

export const REVEAL_DIRECTIONS: readonly { readonly label: string; value: RevealDirection }[] = [
  { get label() { return i18n.t(($) => $.game.narrationRevealConfig.direction.bottom); }, value: 'bottom' },
  { get label() { return i18n.t(($) => $.game.narrationRevealConfig.direction.top); }, value: 'top' },
  { get label() { return i18n.t(($) => $.game.narrationRevealConfig.direction.left); }, value: 'left' },
  { get label() { return i18n.t(($) => $.game.narrationRevealConfig.direction.right); }, value: 'right' },
];

export const REVEAL_SCALE_MODES: readonly { readonly label: string; value: RevealScaleMode }[] = [
  { get label() { return i18n.t(($) => $.game.narrationRevealConfig.scaleMode.uniform); }, value: 'uniform' },
  { get label() { return i18n.t(($) => $.game.narrationRevealConfig.scaleMode.axis); }, value: 'axis' },
];

export const DEFAULT_REVEAL_EASING = REVEAL_EASINGS[0].value;
export const DEFAULT_REVEAL_FADE = true; // preserves the prior fade-on default
export const DEFAULT_REVEAL_MOVE = false;
/* eslint-disable no-restricted-syntax -- direction and scale-mode ids, not text */
export const DEFAULT_REVEAL_MOVE_DIRECTION: RevealDirection = 'bottom';
export const DEFAULT_REVEAL_MOVE_DISTANCE = 0.5;
export const DEFAULT_REVEAL_SCALE = false;
export const DEFAULT_REVEAL_SCALE_MODE: RevealScaleMode = 'uniform';
export const DEFAULT_REVEAL_SCALE_DIRECTION: RevealDirection = 'bottom';
/* eslint-enable no-restricted-syntax */
export const DEFAULT_REVEAL_SCALE_AMOUNT = 0.4;
export const DEFAULT_REVEAL_BLUR = false;
export const DEFAULT_REVEAL_BLUR_AMOUNT = 4;
// Preview display fallback when a minimum is "unlimited" (0), so the preview is still visible.
export const DEFAULT_PREVIEW_DURATION = 400;
export const DEFAULT_PREVIEW_STAGGER = 40;
// User minimums: the rate-derived reveal is floored to these so a fast model can't blow past a readable
// pace. 0 = no floor (unlimited). Shown user-facing as "Unlimited".
// 250ms keeps Move, Scale and Blur visible on a fast stream, where the rate-derived fade is a frame or two.
export const DEFAULT_REVEAL_MIN_DURATION = 250;
export const DEFAULT_REVEAL_MIN_STAGGER = 0;

/** The spec with Move and Scale off when the OS asks for reduced motion. Fade and Blur do not move text. */
export const reducedMotionSpec = (s: RevealSpec, reduce: boolean): RevealSpec =>
  (reduce ? { ...s, move: false, scale: false } : s);

/** The ranges of the reveal dialog's sliders. A stored value outside its range takes the default. */
export const REVEAL_RANGES = {
  moveDistance: { min: 0.1, max: 2, step: 0.05 },
  scaleAmount: { min: 0.05, max: 0.9, step: 0.05 },
  blurAmount: { min: 1, max: 12, step: 1 },
  minDuration: { min: 0, max: 1400, step: 50 },
  minStagger: { min: 0, max: 150, step: 5 },
} as const;

/** A word reveal's per-word fade length and the delay between words, in ms. `maxBacklogMs` caps how far
 *  ahead of now Streamdown schedules words; unset means no cap. */
export interface RevealTiming { duration: number; stagger: number; maxBacklogMs?: number }

/** Any effect enabled ⇒ animate the reveal; none ⇒ fall back to the smooth crawl. */
export const revealActive = (s: RevealSpec): boolean => s.fade || s.move || s.scale || s.blur;

/** The composed keyframe to use — the blur variant only when Blur is on, so words don't carry a
 *  filter layer for nothing. */
// eslint-disable-next-line i18next/no-literal-string -- keyframe names, not text
export const revealAnimName = (s: RevealSpec): string => (s.blur ? 'reveal-blur' : 'reveal');

const moveOffset = (direction: RevealDirection, dist: number): [number, number] => {
  const map: Record<RevealDirection, [number, number]> = {
    bottom: [0, dist], top: [0, -dist], left: [-dist, 0], right: [dist, 0],
  };
  return map[direction];
};

/** Container CSS vars feeding the composed reveal keyframe. Each enabled effect contributes its vars;
 *  unset vars sit at their identity (0 offset, scale 1, blur 0, opacity 1), so combinations compose. */
export function revealVars(s: RevealSpec): Record<string, string> {
  const vars: Record<string, string> = {};
  if (s.fade) vars['--rl-o'] = '0';
  if (s.move) {
    const [x, y] = moveOffset(s.moveDirection, s.moveDistance);
    /* eslint-disable i18next/no-literal-string -- CSS lengths, not text */
    vars['--rl-x'] = `${x}em`;
    vars['--rl-y'] = `${y}em`;
    /* eslint-enable i18next/no-literal-string */
  }
  if (s.scale) {
    if (s.scaleMode === 'uniform') {
      vars['--rl-sx'] = String(s.scaleAmount);
      vars['--rl-sy'] = String(s.scaleAmount);
    } else {
      const vertical = s.scaleDirection === 'top' || s.scaleDirection === 'bottom';
      vars['--rl-sx'] = vertical ? '1' : String(s.scaleAmount);
      vars['--rl-sy'] = vertical ? String(s.scaleAmount) : '1';
      vars['--rl-origin'] = s.scaleDirection; // valid transform-origin keyword
    }
  }
  // eslint-disable-next-line i18next/no-literal-string -- a CSS length, not text
  if (s.blur) vars['--rl-blur'] = `${s.blurAmount}px`;
  // Transforms need a box; inline words wrap exactly as the settled text does.
  if (s.move || s.scale) vars['--rl-display'] = 'inline-block';
  return vars;
}

// Word-cadence bounds (ms per word), a readability clamp on the measured pace: a giant arrival gap
// can't drag the reveal to a crawl, and a burst can't drive it below a legible speed. 300ms ≈ 3.3 w/s.
export const STAGGER_MIN = 8;
export const STAGGER_MAX = 300;
// Per-word fade length as a multiple of the cadence — keeps a roughly constant number of words
// mid-fade at any speed (fast streams fade quick-and-tight, slow ones linger). Kept small on purpose:
// Streamdown re-renders old words with duration 0 on every release, so any word still mid-fade at a
// sentence boundary SNAPS to full opacity — the smaller the spread, the fewer words are ever mid-fade
// when that happens (at 4, the fade is mostly done within the sentence's own rhythm span).
export const FADE_SPREAD = 4;

export const DEFAULT_STAGGER = 40;
export const DEFAULT_DURATION = DEFAULT_STAGGER * FADE_SPREAD;

// Arrival-measurement pacing (see useSentenceReveal). The reveal doesn't estimate tokens/sec — it
// measures the wall-clock gap between sentence arrivals and reveals at that rate, holding a small
// backlog buffer so it never runs dry (stutter) nor lags far behind (trail):
//  - A rate sample is only trusted when its gap is real; sub-threshold gaps are the server's token
//    burst (many sentences at once) and would read as infinitely fast, so they're ignored.
export const ARRIVAL_MIN_GAP_MS = 30;
//  - The measured ms/word is smoothed (EMA) so one jittery gap doesn't jerk the pace.
export const ARRIVAL_EMA_ALPHA = 0.35;
//  - The controller targets this backlog (words already arrived but not yet revealed). Above it the
//    reveal speeds up to drain; below it, slows to let the buffer refill — converging on the target.
//    It MUST exceed the longest sentence: the equilibrium backlog is this value, and lumpy sentence-
//    sized arrivals swing it by ±(a sentence), so a target under one sentence lets the buffer hit zero
//    between arrivals — a starve/stutter every sentence. ~2 sentences keeps it comfortably above empty.
export const TARGET_BUFFER_WORDS = 30;
//  - Once arrival is over there's no starving, so drain toward near-empty (this smaller target) rather
//    than holding the big buffer — keeps the post-generation tail short.
export const DRAIN_TARGET_WORDS = 4;
//  - Bounds on that speed-up/slow-down so the controller stays gentle and never stalls or sprints.
export const PACE_CORRECTION_MIN = 0.5;
export const PACE_CORRECTION_MAX = 2;
//  - The tail's speed-up is capped lower: a sprint at the end reads as uneven pace.
export const DRAIN_CORRECTION_MIN = 0.75;

// Quote-aware pacing (Q72): the reveal slows ahead of a quote whose speaker color is not back yet.
//  - A gated pace eases toward each new value over about this many ms.
export const PACE_EASE_MS = 500;
//  - The run time this device starts from before its first measured run, in ms.
export const DEFAULT_QUOTE_RUN_MS = 250;
//  - The longest the reveal holds at one quote before it shows it uncolored, in ms.
export const QUOTE_HOLD_MAX_MS = 5000;
//  - A turn falls back to coloring after narration once one run takes longer than the stream needs to bring
//    this many words (Q74).
export const QUOTE_FALLBACK_RUN_WORDS = 50;

export { clamp }; // re-exported (from ./utils) so existing importers/tests keep their path

/** Apply the user's minimum floors to a timing (0 = no floor): stagger can't drop below `minStagger`,
 *  and duration can't drop below `minDuration` (re-derived from the floored stagger so the fade keeps
 *  a sensible spread). Lets a fast model be pinned to a readable minimum pace. */
export function flooredTiming(t: RevealTiming, minStagger: number, minDuration: number): RevealTiming {
  const stagger = Math.max(t.stagger, minStagger);
  return { stagger, duration: Math.max(stagger * FADE_SPREAD, minDuration) };
}

/** The reveal cadence (ms/word) for the given measured arrival rate and current backlog: the measured
 *  ms/word, nudged toward holding a target backlog — faster when the backlog is over target, slower when
 *  under — then clamped to the readable bounds. While streaming, the target is `TARGET_BUFFER_WORDS` (a
 *  cushion against starving). Once `drainingOnly` (arrival finished), it targets the much smaller
 *  `DRAIN_TARGET_WORDS` and never slows below the measured rate, so the tail empties promptly.
 *  `bufferWords` and `correctionMin` replace the streaming target and the catch-up bound. */
export function pacedStagger(
  msPerWord: number, backlogWords: number, drainingOnly: boolean,
  bufferWords = TARGET_BUFFER_WORDS, correctionMin = PACE_CORRECTION_MIN,
): number {
  const target = drainingOnly ? DRAIN_TARGET_WORDS : bufferWords;
  let correction = clamp(target / Math.max(backlogWords, 1), correctionMin, PACE_CORRECTION_MAX);
  if (drainingOnly) correction = clamp(correction, DRAIN_CORRECTION_MIN, 1);
  return clamp(msPerWord * correction, STAGGER_MIN, STAGGER_MAX);
}
