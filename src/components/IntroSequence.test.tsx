import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IntroSequence } from './IntroSequence';

let clock = 0;
let nextFrame = 1;
const frames = new Map<number, FrameRequestCallback>();
/** Set by the first canvas clear: the animation clears each frame, and the hold never does. */
let started = false;

/** A 2D context for jsdom, which has none. Text measures 10 px wide, and the pixel read finds no letters. */
function fakeContext() {
  const answers: Record<string | symbol, unknown> = {
    clearRect: () => { started = true; },
    measureText: () => ({ width: 10 }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };
  return new Proxy(answers, { get: (target, key) => (key in target ? target[key] : () => {}) });
}

/** Plays evenly paced frames until the animation starts or `limitMs` passes. Returns the time played. */
function play(frameMs: number, limitMs: number): number {
  const from = clock;
  while (!started && clock - from < limitMs) {
    clock += frameMs;
    const due = [...frames.values()];
    frames.clear();
    for (const fn of due) fn(clock);
  }
  return clock - from;
}

const barOpacity = () => screen.getByText('Getting Ready…').parentElement?.style.opacity;

/** Renders the intro and lets its font load settle, so the hold is waiting for its first frame. */
async function open(ready: boolean) {
  const view = render(<IntroSequence pace="snap" ready={ready} onComplete={() => {}} />);
  await act(async () => { await new Promise((done) => { setTimeout(done, 0); }); });
  return view;
}

beforeEach(() => {
  clock = 1000;
  nextFrame = 1;
  started = false;
  frames.clear();
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(fakeContext as unknown as HTMLCanvasElement['getContext']);
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { frames.set(nextFrame, fn); return nextFrame++; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id); });
  vi.stubGlobal('FontFace', class { load() { return Promise.reject(new Error('jsdom loads no fonts')); } });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the hold before the welcome intro', () => {
  it.each([8, 31, 50])('starts at once on a screen with steady %i ms frames', async (frameMs) => {
    await open(true);
    expect(play(frameMs, 6000)).toBeLessThanOrEqual(frameMs * 3);
    expect(started).toBe(true);
    expect(barOpacity()).toBe('0');
  });

  it('waits for the worlds to load, and shows the Getting Ready bar meanwhile', async () => {
    const view = await open(false);
    play(16, 500);
    expect(barOpacity()).toBe('0');
    play(16, 1500);
    expect(started).toBe(false);
    expect(barOpacity()).toBe('1');

    view.rerender(<IntroSequence pace="snap" ready onComplete={() => {}} />);
    play(16, 100);
    expect(started).toBe(true);
    expect(barOpacity()).toBe('0');
  });

  it('starts after four seconds when the worlds never finish loading', async () => {
    await open(false);
    const held = play(16, 6000);
    expect(started).toBe(true);
    expect(held).toBeGreaterThanOrEqual(4000);
    expect(held).toBeLessThan(4100);
  });
});
