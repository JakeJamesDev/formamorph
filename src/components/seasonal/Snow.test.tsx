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

function transition(target: Element, type: string, propertyName: string) {
  target.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { propertyName }));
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

  describe('while a capped surface slides', () => {
    let marked: HTMLElement;
    let read: ReturnType<typeof vi.spyOn>;
    /** How often the surface's rect was read during `frames` frames. */
    const reads = () => read.mock.contexts.filter((element: unknown) => element === marked).length;
    const readsOver = (frames: number) => {
      const before = reads();
      for (let i = 0; i < frames; i++) step();
      return reads() - before;
    };

    beforeEach(() => {
      marked = document.createElement('div');
      marked.setAttribute('data-season-cap', '');
      document.body.append(marked);
      const rect = { top: 200, left: 0, right: 300, bottom: 400, width: 300, height: 200 } as DOMRect;
      read = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect);
    });
    afterEach(() => marked.remove());

    it.each([true, false])('measures the caps every frame, and stops when the slide ends (motion %s)', (motion) => {
      scene(motion);
      step();
      expect(readsOver(3)).toBe(0);
      transition(marked, 'transitionrun', 'transform');
      expect(readsOver(3)).toBe(3);
      transition(marked, 'transitionend', 'transform');
      // One last measure at the resting place.
      expect(readsOver(1)).toBe(1);
      expect(readsOver(3)).toBe(0);
      if (!motion) expect(pending.size).toBe(0);
    });

    it('stops when the slide is canceled, and when the surface leaves the document', () => {
      scene(true);
      step();
      transition(marked, 'transitionrun', 'transform');
      transition(marked, 'transitioncancel', 'transform');
      step();
      expect(readsOver(3)).toBe(0);
      const other = document.createElement('div');
      document.body.append(other);
      transition(other, 'transitionrun', 'transform');
      expect(readsOver(2)).toBe(2);
      other.remove();
      step();
      expect(readsOver(3)).toBe(0);
    });

    it('ignores a transition that moves nothing', () => {
      scene(true);
      step();
      transition(marked, 'transitionrun', 'background-color');
      step();
      expect(readsOver(3)).toBe(0);
    });

    it('leaves no frame request behind when it unmounts mid-slide in the still scene', () => {
      const { unmount } = scene(false);
      transition(marked, 'transitionrun', 'transform');
      step();
      expect(pending.size).toBeGreaterThan(0);
      unmount();
      expect(pending.size).toBe(0);
    });
  });
});
