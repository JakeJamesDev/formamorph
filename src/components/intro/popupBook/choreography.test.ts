import { describe, expect, it } from 'vitest';
import type { IntroPace } from '../introScene';
import { project, viewFrom } from './camera';
import { PLANS, poseAt, stillTime } from './choreography';
import { boardFaces, foldSheet, lifts, type Vec3 } from './fold';
import { SPREADS } from './spreads';

const PACES: IntroPace[] = ['cine', 'snap'];
const SCREENS = [[1280, 800], [2560, 1080], [1024, 1366], [390, 844]] as const;
const CASES = PACES.flatMap((pace) => SCREENS.map(([width, height]) => ({ pace, width, height })));

/** Everything the screen shows of the book at one moment, in screen places. */
function look(pace: IntroPace, t: number, aspect: number) {
  const pose = poseAt(t, PLANS[pace], aspect), view = viewFrom(pose.eye, pose.target, aspect), { angles } = pose;
  const thick = angles.map((_, i) => (i % (angles.length - 1) ? 0.0015 : 0.022)), lift = lifts(angles, thick), n = angles.length - 2;
  const side = (i: number) => ({ angle: angles[i], lift: lift[i], thick: thick[i] }), place = (at: Vec3) => project(view, at);
  return {
    pose,
    boards: angles.flatMap((angle, i) => boardFaces(angle, lift[i], thick[i])[1].at.map(place)),
    lastPage: boardFaces(angles[n + 1], lift[n + 1], thick[n + 1])[1].at.map(place),
    name: foldSheet(SPREADS.name[1], side(n), side(n + 1), pose.sway[n]).flatMap(({ at }) => at.map(place)),
  };
}

describe.each(CASES)('the $pace book on a $width x $height screen', ({ pace, width, height }) => {
  const plan = PLANS[pace], { turns, end } = plan, aspect = width / height, [leaves] = turns[turns.length - 1];

  it('keeps the whole book in view until the last page turns', () => {
    for (let t = 0; t < leaves - 0.2; t += 0.1) for (const [x, y] of look(pace, t, aspect).boards) {
      expect(Math.abs(x), `x at ${t.toFixed(1)} s`).toBeLessThan(1);
      expect(Math.abs(y), `y at ${t.toFixed(1)} s`).toBeLessThan(1);
    }
  });

  it('shows the whole name, across more than half the screen, while it stands', () => {
    for (let t = stillTime(plan); t < leaves; t += 0.1) {
      const xs = look(pace, t, aspect).name.map(([x]) => x);
      expect(Math.max(...xs.map(Math.abs))).toBeLessThan(1);
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1);
    }
  });

  it('ends with the last page over the whole screen, and the menu through it', () => {
    const { lastPage, pose } = look(pace, end, aspect), xs = lastPage.map(([x]) => x), ys = lastPage.map(([, y]) => y);
    // Its corners are level, so the box around them is the page.
    expect(Math.max(xs[0], xs[2]) * Math.max(xs[1], xs[3])).toBeLessThan(-1);
    expect([Math.min(...ys), Math.max(...ys)].map(Math.abs).every((y) => y > 1)).toBe(true);
    expect(pose.paper).toBe(0);
    expect(pose.shadow).toBe(0);
  });

  it('never jumps', () => {
    const step = 1 / 120;
    const state = (t: number) => {
      const { angles, sway, eye, target, paper, shadow, kicker } = poseAt(t, plan, aspect), far = Math.hypot(...eye.map((v, i) => v - target[i]));
      // The camera's moves count as the screen shows them: against its distance.
      return [...angles, ...sway, ...[...eye, ...target].map((v) => v / far), paper, shadow, kicker];
    };
    let before = state(0);
    for (let t = step; t <= end; t += step) {
      const now = state(t);
      now.forEach((value, i) => expect(Math.abs(value - before[i]), `value ${i} at ${t.toFixed(2)} s`).toBeLessThan(0.04));
      before = now;
    }
  });
});
