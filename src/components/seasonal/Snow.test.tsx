import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Drifts, Snowfall } from './Snow';
import { resetSettleClock, settleElapsed } from './snowDepth';

/** Each canvas's 2D context, by canvas. */
const contexts = new Map<HTMLCanvasElement, CanvasRenderingContext2D>();

/** A 2D context whose drawing calls do nothing and whose fields keep what was set; jsdom has no canvas. */
function fakeContext(this: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => (key in target ? target[key] : () => undefined),
    set: (target, key, value) => { target[key] = value; return true; },
  }) as unknown as CanvasRenderingContext2D;
  contexts.set(this, ctx);
  return ctx;
}

/** Frame requests not yet run or canceled. */
const pending = new Set<number>();
const callbacks = new Map<number, FrameRequestCallback>();
let nextFrame = 1;
let clock = 0;

/** Runs every frame request that is waiting now, once. */
function step() {
  clock += 16;
  for (const [id, fn] of [...callbacks]) {
    callbacks.delete(id);
    pending.delete(id);
    fn(clock);
  }
}

const listeners = new Map<EventTarget, Map<string, number>>();
let observers = 0;

function trackListeners(target: EventTarget) {
  const counts = new Map<string, number>();
  listeners.set(target, counts);
  const add = target.addEventListener.bind(target);
  const remove = target.removeEventListener.bind(target);
  vi.spyOn(target, 'addEventListener').mockImplementation((type, fn, options) => {
    counts.set(type, (counts.get(type) ?? 0) + 1);
    add(type, fn, options);
  });
  vi.spyOn(target, 'removeEventListener').mockImplementation((type, fn, options) => {
    counts.set(type, (counts.get(type) ?? 0) - 1);
    remove(type, fn, options);
  });
}

const live = (target: EventTarget) => [...(listeners.get(target) ?? [])].filter(([, n]) => n !== 0);

beforeEach(() => {
  resetSettleClock();
  contexts.clear();
  pending.clear();
  observers = 0;
  vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval'] });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    fakeContext as unknown as HTMLCanvasElement['getContext'],
  );
  callbacks.clear();
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    pending.add(nextFrame);
    callbacks.set(nextFrame, fn);
    return nextFrame++;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { pending.delete(id); callbacks.delete(id); });
  const Native = MutationObserver;
  vi.stubGlobal('MutationObserver', class extends Native {
    observe(...args: Parameters<MutationObserver['observe']>) { observers++; super.observe(...args); }
    disconnect() { observers--; super.disconnect(); }
  });
  trackListeners(window);
  trackListeners(document);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function scene(motion: boolean, depth = 0.6) {
  return render(<><Drifts depth={depth} motion={motion} /><Snowfall motion={motion} /></>);
}

describe('the snow', () => {
  it('requests no frame with the motion flag off', () => {
    scene(false);
    expect(document.querySelector('[data-season-drifts]')).not.toBeNull();
    expect(pending.size).toBe(0);
  });

  it('renders no snowfall in the still scene', () => {
    render(<Snowfall motion={false} />);
    expect(document.querySelector('[data-season-snowfall]')).toBeNull();
  });

  it.each([true, false])('watches no scroll, transition or document change for the snowfall (motion %s)', (motion) => {
    render(<Snowfall motion={motion} />);
    const types = [...live(window), ...live(document)].map(([type]) => type);
    for (const type of ['scroll', 'transitionrun', 'transitionend', 'transitioncancel']) expect(types).not.toContain(type);
    expect(observers).toBe(0);
  });

  it('recolors the flakes on the next frame after a theme switch', () => {
    render(<Snowfall motion />);
    const canvas = document.querySelector('[data-season-snowfall]') as HTMLCanvasElement;
    canvas.style.color = 'rgb(1, 2, 3)';
    step();
    expect(contexts.get(canvas)?.fillStyle).toBe('rgb(1, 2, 3)');
    canvas.style.color = 'rgb(4, 5, 6)';
    step();
    expect(contexts.get(canvas)?.fillStyle).toBe('rgb(4, 5, 6)');
    expect(contexts.get(canvas)?.strokeStyle).toBe('rgb(4, 5, 6)');
  });

  it('leaves the settle clock unstarted in the still scene', () => {
    scene(false);
    expect(settleElapsed(5)).toBe(0);
  });

  it('runs a frame loop with motion', () => {
    scene(true);
    expect(pending.size).toBeGreaterThan(0);
  });

  it.each([true, false])('leaves no frame request, timer, listener or observer behind at unmount (motion %s)', (motion) => {
    const { unmount } = scene(motion);
    expect(live(window).length + live(document).length).toBeGreaterThan(0);
    // A layout change just before unmount leaves a redraw waiting in the still scene.
    window.dispatchEvent(new Event('resize'));
    unmount();
    expect(pending.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(live(window)).toEqual([]);
    expect(live(document)).toEqual([]);
    expect(observers).toBe(0);
  });

  it('stops the frame loop while the document is hidden', () => {
    scene(true);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(pending.size).toBe(0);
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(pending.size).toBeGreaterThan(0);
  });

  it('redraws the drifts in the new snow color after a theme switch', async () => {
    scene(false);
    const drifts = document.querySelector('[data-season-drifts]');
    const styled = vi.spyOn(window, 'getComputedStyle');
    const reads = () => styled.mock.calls.filter(([element]) => element === drifts).length;
    try {
      document.documentElement.setAttribute('data-theme', 'forest');
      // Mutation records arrive in a microtask.
      await Promise.resolve();
      expect(reads()).toBe(1);
    } finally {
      document.documentElement.removeAttribute('data-theme');
    }
  });
});
