import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Drifts, Snowfall } from './Snow';
import { resetSettleClock, settleElapsed } from './snowDepth';

/** A 2D context whose drawing calls do nothing; jsdom has no canvas. */
function fakeContext(): CanvasRenderingContext2D {
  return new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => (key in target ? target[key] : () => undefined),
    set: (target, key, value) => { target[key] = value; return true; },
  }) as unknown as CanvasRenderingContext2D;
}

/** Frame requests not yet run or canceled. */
const pending = new Set<number>();
let nextFrame = 1;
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
  pending.clear();
  observers = 0;
  vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval'] });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    fakeContext as unknown as HTMLCanvasElement['getContext'],
  );
  vi.stubGlobal('requestAnimationFrame', (_fn: FrameRequestCallback) => { pending.add(nextFrame); return nextFrame++; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { pending.delete(id); });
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
  return render(<><Drifts depth={depth} motion={motion} /><Snowfall depth={depth} motion={motion} /></>);
}

describe('the snow', () => {
  it('requests no frame with the motion flag off', () => {
    scene(false);
    expect(document.querySelector('[data-season-drifts]')).not.toBeNull();
    expect(document.querySelector('[data-season-snowfall]')).not.toBeNull();
    expect(pending.size).toBe(0);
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

  it('caps only the surfaces that carry the marker', () => {
    const marked = document.createElement('div');
    marked.setAttribute('data-season-cap', '');
    const plain = document.createElement('div');
    document.body.append(marked, plain);
    const rect = { top: 200, left: 0, right: 300, bottom: 400, width: 300, height: 200 } as DOMRect;
    const read = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect);
    try {
      scene(false);
      const readFrom = read.mock.contexts;
      expect(readFrom).toContain(marked);
      expect(readFrom).not.toContain(plain);
    } finally {
      marked.remove();
      plain.remove();
    }
  });
});
