import { describe, expect, it } from 'vitest';
import { SHOW_SECONDS, confettiCount, drawConfetti, drawFireworks } from './showFrames';

const COLORS = ['gold', 'warm', 'primary', 'pink', 'blue', 'green', 'violet'];
const VIEW = { width: 1440, height: 900 };

/** A canvas context that records every method call and property write, in order. */
function recordingContext() {
  const calls: string[] = [];
  const ctx = new Proxy({}, {
    get: (_, name) => (...args: unknown[]) => { calls.push(`${String(name)}(${args.map((a) => JSON.stringify(a)).join(',')})`); },
    set: (_, name, value) => { calls.push(`${String(name)}=${JSON.stringify(value)}`); return true; },
  }) as CanvasRenderingContext2D;
  return { ctx, calls };
}

const draws = (calls: string[]) => calls.filter((call) => /^(stroke|fill|fillRect)\(/.test(call));

describe.each([
  ['fireworks', drawFireworks],
  ['confetti', drawConfetti],
] as const)('the %s time function', (_, draw) => {
  const at = (t: number, view = VIEW) => {
    const { ctx, calls } = recordingContext();
    draw(ctx, view, t, COLORS);
    return calls;
  };

  it('draws nothing before the start or from the show length on', () => {
    for (const t of [-5, -0.01, SHOW_SECONDS, SHOW_SECONDS + 3]) expect(at(t)).toEqual([]);
  });

  it('draws at 5 s', () => {
    expect(draws(at(5)).length).toBeGreaterThan(0);
  });

  it('gives the same draw calls for the same time', () => {
    expect(at(7.25)).toEqual(at(7.25));
    expect(at(7.25)).not.toEqual(at(7.5));
  });

  it('draws in more than one show color', () => {
    const fills = new Set([...at(3), ...at(5), ...at(7)].filter((c) => /^(strokeStyle|fillStyle)=/.test(c)));
    expect(fills.size).toBeGreaterThan(3);
  });
});

describe('the confetti count', () => {
  it('gives a narrow window fewer pieces, never under a third', () => {
    expect(confettiCount(1440)).toBe(170);
    expect(confettiCount(2560)).toBe(170);
    expect(confettiCount(720)).toBe(85);
    expect(confettiCount(360)).toBe(confettiCount(200));
    expect(confettiCount(360)).toBeGreaterThan(50);
  });

  it('still falls in the last seconds, while the fade runs', () => {
    const { ctx, calls } = recordingContext();
    drawConfetti(ctx, VIEW, SHOW_SECONDS - 1, COLORS);
    expect(calls.filter((call) => call.startsWith('fillRect(')).length).toBeGreaterThan(0);
  });

  it('draws fewer pieces on a narrow window', () => {
    const pieces = (width: number) => {
      const { ctx, calls } = recordingContext();
      drawConfetti(ctx, { width, height: 900 }, 8, COLORS);
      return calls.filter((call) => call.startsWith('fillRect(')).length;
    };
    expect(pieces(390)).toBeLessThan(pieces(1440));
  });
});
