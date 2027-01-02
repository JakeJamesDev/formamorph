import { lerp, smooth, span } from '../easing';
import type { IntroPace } from '../introScene';
import { VIEW_SLOPE } from './camera';
import type { Vec3 } from './fold';
import { PAGE_DEPTH, PAGE_WIDTH, type SpreadName } from './spreads';

/** Seconds. */
type Turn = readonly [from: number, to: number];

/** Which spreads the book holds, and when each of its boards turns. There is one more board than spreads. */
export interface BookPlan { spreads: readonly SpreadName[]; turns: readonly Turn[]; end: number }

export const PLANS: Record<IntroPace, BookPlan> = {
  cine: { spreads: ['forest', 'sea', 'name'], turns: [[0.35, 1.6], [3.35, 4.85], [6.35, 7.8], [9.6, 11]], end: 11.4 },
  // A replay opens on the sea, so one scene still changes into the next.
  snap: { spreads: ['sea', 'name'], turns: [[0.2, 1.35], [2.35, 3.65], [4.95, 6.25]], end: 6.6 },
};

/** One moment of the book. */
export interface BookPose {
  /** How far each board has turned. 0 lies on the right, and half a turn lies on the left. */
  angles: number[];
  /** How far each spread's sheets sway. */
  sway: number[];
  eye: Vec3;
  target: Vec3;
  /** 1 shows the last page as paper, and 0 shows the menu through it. */
  paper: number;
  /** How much of the book's shadow lies on the table. */
  shadow: number;
  /** The "Welcome To…" line's opacity. */
  kicker: number;
}

/** Reads a smooth curve through `points`: no corners, and no swing past a point. */
export function glide(t: number, points: readonly (readonly [number, number])[]): number {
  const last = points.length - 1;
  if (t <= points[0][0]) return points[0][1];
  if (t >= points[last][0]) return points[last][1];
  const rise = (i: number) => (points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]);
  const slope = (i: number) => {
    if (i === 0 || i === last) return 0;
    const before = rise(i - 1), after = rise(i);
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  };
  const i = points.findIndex(([at]) => at > t) - 1, [from, a] = points[i], [to, b] = points[i + 1];
  const w = to - from, u = (t - from) / w;
  return a * (1 + 2 * u) * (1 - u) ** 2 + w * slope(i) * u * (1 - u) ** 2 + b * u * u * (3 - 2 * u) + w * slope(i + 1) * u * u * (u - 1);
}

/** A page lands with a small bounce. The last one does not, because the camera is on its way into it. */
function turned(t: number, [from, to]: Turn, bounces: boolean) {
  const after = t - to;
  return after > 0 && bounces ? 1 - 0.018 * Math.exp(-after * 6) * Math.abs(Math.sin(after * 11)) : smooth(span(t, from, to));
}

/** Paper sways a little after its page lands. */
function swayAt(t: number, [, to]: Turn) {
  const after = t - (to - 0.18);
  return after < 0 ? 0 : 0.11 * Math.exp(-after * 3.2) * Math.sin(after * 13);
}

/**
 * The camera follows the book: over the cover, over the open scenes, then level with the name. It starts to rise while
 * the name still stands, and goes into the last page once that page is past upright.
 */
function cameraAt(t: number, turns: readonly Turn[], aspect: number): Pick<BookPose, 'eye' | 'target'> {
  const [opens, opened] = turns[0], scenes = turns.slice(1, -1), [names, named] = scenes[scenes.length - 1], [leaves, left] = turns[turns.length - 1];
  const tall = smooth(span(1 / aspect, 1, 1.8)), open = smooth(span(t, opens + 0.1, opened - 0.1)), into = smooth(span(t, leaves + 0.7, left + 0.3));
  /** Rises over each page that turns between two scenes, so the change shows. */
  const overPages = (low: number, high: (last: boolean) => number, after: number) => scenes.flatMap(([from, to], i) => {
    const last = i === scenes.length - 1;
    return [[from, low], [from + 0.75, high(last)], ...(last ? [] : [[to + 0.25, after]])] as [number, number][];
  });

  const tilt = glide(t, [[0, 0.95], [opens + 0.05, 0.92], [opened + 0.2, 0.48], ...overPages(0.45, (last) => (last ? 0.58 : 0.6), 0.48), [named + 0.4, 0.28], [leaves - 0.8, 0.29], [left + 0.2, 1.55]])
    + 0.2 * tall * open * (1 - smooth(span(t, leaves, left + 0.2)));
  const fit = lerp(Math.max(1, 0.98 / aspect), Math.max(1, lerp(1.46, 1.34, tall) / aspect), open);
  const fill = (0.92 * Math.min(PAGE_DEPTH, PAGE_WIDTH / aspect)) / (2 * VIEW_SLOPE);
  const reach = lerp(glide(t, [[0, 6.1], [opened + 0.1, 5.8], [names, 5.7], [named + 0.4, 5], [leaves - 0.3, 4.95], [leaves + 0.65, 6.5]]) * fit, fill, into);

  // The view drifts while the book is open, and holds still for the end.
  const calm = 1 - smooth(span(t, leaves - 0.2, leaves + 1));
  const x = lerp(glide(t, [[0, PAGE_WIDTH / 2], [opens - 0.05, PAGE_WIDTH / 2], [opened, 0]]), -PAGE_WIDTH / 2, smooth(span(t, leaves + 0.5, left + 0.1))) + Math.sin(t * 0.5) * 0.06 * calm;
  const y = glide(t, [[0, 0.05], [opens - 0.05, 0.1], [opens + 0.6, 0.82], [opened + 0.2, 0.5], ...overPages(0.5, () => 0.88, 0.5), [named + 0.4, 0.42], [leaves - 0.4, 0.42], [left - 0.2, 0.06]]);
  return {
    eye: [x + Math.sin(t * 0.45 - 1) * 0.28 * calm, y + Math.sin(tilt) * reach, Math.cos(tilt) * reach],
    target: [x, y, 0],
  };
}

export function poseAt(t: number, { turns, spreads, end }: BookPlan, aspect: number): BookPose {
  const last = turns.length - 1, [leaves] = turns[last];
  return {
    angles: turns.map((turn, i) => turned(t, turn, i < last) * Math.PI),
    sway: spreads.map((_, i) => swayAt(t, turns[i])),
    ...cameraAt(t, turns, aspect),
    paper: 1 - smooth(span(t, leaves + 0.95, end - 0.02)),
    shadow: 1 - smooth(span(t, leaves + 0.2, leaves + 0.9)),
    kicker: smooth(span(t, 0.2, 0.7)) * (1 - smooth(span(t, leaves - 0.6, leaves - 0.1))),
  };
}

/** The name stands still on its page. */
export const stillTime = ({ turns }: BookPlan) => turns[turns.length - 1][0] - 0.8;
