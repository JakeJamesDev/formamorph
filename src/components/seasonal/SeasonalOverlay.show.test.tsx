import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SHOW_RECORD_KEY } from '@/lib/newYearShowRecord';
import { stubReducedMotion } from '@/test/reducedMotion';
import { SeasonalOverlay } from './SeasonalOverlay';
import { SHOW_SECONDS } from './showFrames';

// The overlay alone, so the only frame requests and listeners in the page are its own.
const screens = vi.hoisted(() => ({ phase: 'closed' as string }));
vi.mock('@/contexts/ScreensContext', () => ({ useScreensState: () => ({ phase: screens.phase }) }));
vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ seasonalScenes: true }) }));
vi.mock('@/lib/devRouter', () => ({ useDevRoute: () => null }));
vi.mock('./SeasonCap', () => ({ SeasonCapsProvider: ({ children }: { children: React.ReactNode }) => children }));

const MIDNIGHT = new Date(2027, 0, 1).getTime();
const NEW_YEAR_NOON = new Date(2027, 0, 1, 12).getTime();
const FRAME_MS = 16;

/** Frame requests the page holds now; a frame runs only when the test runs it. */
const frames = new Map<number, FrameRequestCallback>();

beforeEach(() => {
  screens.phase = 'closed';
  localStorage.clear();
  frames.clear();
  let next = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.set(++next, callback); return next; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id); });
  // A context for the show's canvases only: the snowfall and the drifts skip drawing, so every frame request is the show's.
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true }) as CanvasRenderingContext2D;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return this.dataset.seasonShow ? ctx : null;
  } as typeof HTMLCanvasElement.prototype.getContext);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Render the overlay with the clock faked and set to `time`. */
function overlayAt(time: number) {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
  vi.setSystemTime(time);
  return render(<SeasonalOverlay><div /></SeasonalOverlay>);
}

const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
/** Advance the clock by `ms`, running the frames the page asks for along the way. */
function play(ms: number) {
  for (let t = 0; t < ms; t += FRAME_MS) {
    advance(FRAME_MS);
    const due = [...frames.values()];
    frames.clear();
    act(() => due.forEach((callback) => callback(performance.now())));
  }
}
const showCanvases = () => document.querySelectorAll('[data-season-show]');
const record = () => localStorage.getItem(SHOW_RECORD_KEY);

function setVisibility(state: 'visible' | 'hidden') {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
}

describe('the midnight show', () => {
  it('plays on January 1 with no record: both canvases mount, a frame is pending, and the record holds this year', () => {
    overlayAt(NEW_YEAR_NOON);
    expect([...showCanvases()].map((canvas) => canvas.getAttribute('data-season-show'))).toEqual(['fireworks', 'confetti']);
    expect(frames.size).toBe(1);
    expect(record()).toBe('2027');
  });

  it("plays on January 1 with last year's record", () => {
    localStorage.setItem(SHOW_RECORD_KEY, '2026');
    overlayAt(NEW_YEAR_NOON);
    expect(frames.size).toBe(1);
    expect(record()).toBe('2027');
  });

  it("does not play on January 1 with this year's record", () => {
    localStorage.setItem(SHOW_RECORD_KEY, '2027');
    overlayAt(NEW_YEAR_NOON);
    expect(frames.size).toBe(0);
    expect(showCanvases()).toHaveLength(0);
  });

  it('does not play on December 31', () => {
    overlayAt(new Date(2026, 11, 31, 12).getTime());
    expect(frames.size).toBe(0);
    expect(showCanvases()).toHaveLength(0);
    expect(record()).toBeNull();
  });

  it('starts at midnight with the menu open', () => {
    overlayAt(MIDNIGHT - 5_000);
    play(4_900);
    expect(frames.size).toBe(0);
    expect(record()).toBeNull();
    play(400);
    expect(showCanvases()).toHaveLength(2);
    expect(frames.size).toBe(1);
    expect(record()).toBe('2027');
  });

  it("twinkles the sign's and the ball's bulbs fast while it plays, then at the usual pace", () => {
    overlayAt(NEW_YEAR_NOON);
    const durations = () => new Set([...document.querySelectorAll<HTMLElement>('[data-season-year-sign] [data-season-bulb], [data-season-ball] g[style]')]
      .map((bulb) => bulb.style.animationDuration).filter(Boolean));
    expect(durations()).toEqual(new Set(['0.7s']));
    play(SHOW_SECONDS * 1000 + 100);
    expect(durations()).toEqual(new Set(['2.8s']));
  });

  it('stops and leaves no frame request after its length, and does not play again', () => {
    overlayAt(NEW_YEAR_NOON);
    play(SHOW_SECONDS * 1000 - 200);
    expect(frames.size).toBe(1);
    play(300);
    expect(frames.size).toBe(0);
    expect(showCanvases()).toHaveLength(0);
    play(1_000);
    expect(frames.size).toBe(0);
  });

  it('leaves no frame request or listener after unmount during the show', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const { unmount } = overlayAt(NEW_YEAR_NOON);
    play(3_000);
    expect(frames.size).toBe(1);
    unmount();
    expect(frames.size).toBe(0);
    const listeners = (spy: typeof add) => spy.mock.calls.filter(([type]) => type === 'visibilitychange').map(([, fn]) => fn);
    expect(listeners(remove)).toEqual(expect.arrayContaining(listeners(add)));
  });

  it('ends when the document is hidden, and does not resume when it shows again', () => {
    overlayAt(NEW_YEAR_NOON);
    play(2_000);
    setVisibility('hidden');
    expect(frames.size).toBe(0);
    expect(showCanvases()).toHaveLength(0);
    setVisibility('visible');
    play(1_000);
    expect(frames.size).toBe(0);
  });

  it('ends when a screen covers the menu, and does not resume when the menu shows again', () => {
    const view = overlayAt(NEW_YEAR_NOON);
    play(2_000);
    screens.phase = 'open';
    view.rerender(<SeasonalOverlay><div /></SeasonalOverlay>);
    expect(frames.size).toBe(0);
    screens.phase = 'closed';
    view.rerender(<SeasonalOverlay><div /></SeasonalOverlay>);
    play(1_000);
    expect(frames.size).toBe(0);
    expect(showCanvases()).toHaveLength(0);
  });

  it('plays when the menu shows again on January 1 after a screen covered it at midnight', () => {
    screens.phase = 'open';
    const view = overlayAt(MIDNIGHT - 5_000);
    advance(10_000);
    expect(frames.size).toBe(0);
    expect(record()).toBeNull();
    screens.phase = 'closed';
    view.rerender(<SeasonalOverlay><div /></SeasonalOverlay>);
    expect(frames.size).toBe(1);
    expect(record()).toBe('2027');
  });

  it('waits for the document to show before it starts and writes the record', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    overlayAt(NEW_YEAR_NOON);
    expect(frames.size).toBe(0);
    expect(record()).toBeNull();
    setVisibility('visible');
    expect(frames.size).toBe(1);
    expect(record()).toBe('2027');
  });

  it('does not play in a tab that shows after another tab played it', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    overlayAt(NEW_YEAR_NOON);
    localStorage.setItem(SHOW_RECORD_KEY, '2027');
    setVisibility('visible');
    expect(frames.size).toBe(0);
    expect(showCanvases()).toHaveLength(0);
  });

  it('ends at once on a device that gives the canvases no context', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    overlayAt(NEW_YEAR_NOON);
    expect(frames.size).toBe(0);
    expect(showCanvases()).toHaveLength(0);
    const bulb = document.querySelector<HTMLElement>('[data-season-year-sign] [data-season-bulb]');
    expect(bulb?.style.animationDuration).toBe('2.8s');
  });

  it('with reduced motion plays nothing and writes no record', () => {
    stubReducedMotion();
    overlayAt(NEW_YEAR_NOON);
    expect(frames.size).toBe(0);
    expect(showCanvases()).toHaveLength(0);
    expect(record()).toBeNull();
  });
});
