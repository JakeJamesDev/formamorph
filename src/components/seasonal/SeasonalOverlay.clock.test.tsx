import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubReducedMotion } from '@/test/reducedMotion';
import { SeasonalOverlay } from './SeasonalOverlay';
import { COUNTDOWN_TICK_MS } from '@/lib/newYearCountdown';
import { SHOW_RECORD_KEY } from '@/lib/newYearShowRecord';

// The overlay alone, so the only timers and listeners in the page are its own.
const screens = vi.hoisted(() => ({ phase: 'closed' as string }));
vi.mock('@/contexts/ScreensContext', () => ({ useScreensState: () => ({ phase: screens.phase }) }));
vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ seasonalScenes: true }) }));
vi.mock('@/lib/devRouter', () => ({ useDevRoute: () => null }));
// The caps' settle interval has its own tests in SeasonCap.test.tsx; here it would hide the clock's timers.
vi.mock('./SeasonCap', () => ({ SeasonCapsProvider: ({ children }: { children: React.ReactNode }) => children }));

const MIDNIGHT = new Date(2027, 0, 1).getTime();

beforeEach(() => {
  screens.phase = 'closed';
  // The 2027 show already played, so no record write queues jsdom's storage event on a timer of its own.
  localStorage.setItem(SHOW_RECORD_KEY, '2027');
  // jsdom has no canvas; the snow and the drifts skip drawing without a context.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Render the overlay with the clock faked and set to `time`. */
function overlayAt(time: number) {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(time);
  const setInterval = vi.spyOn(globalThis, 'setInterval');
  const view = render(<SeasonalOverlay><div /></SeasonalOverlay>);
  return { ...view, setInterval };
}

const signText = () => document.querySelector('[data-season-year-sign]')?.getAttribute('data-season-year-sign');
const ball = () => document.querySelector<SVGElement>('[data-season-ball]');
const drop = () => Number(ball()?.getAttribute('data-season-ball'));
/** The sign's bulbs left of the window's center line: the tens numeral during the countdown. */
const tensBulbs = () => [...document.querySelectorAll<SVGGElement>('[data-season-bulb]')]
  .filter((bulb) => Number(bulb.querySelector('circle')?.getAttribute('cx')) < window.innerWidth / 2);
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

function setVisibility(state: 'visible' | 'hidden') {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
}

describe('the New Year scene clock', () => {
  it('runs no countdown interval at noon on December 31, only one wake for the countdown', () => {
    const { setInterval } = overlayAt(new Date(2026, 11, 31, 12).getTime());
    expect(signText()).toBe('2026');
    expect(setInterval).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
  });

  it('shows the new year within a minute when the computer slept through midnight', () => {
    overlayAt(new Date(2026, 11, 31, 12).getTime());
    // Sleep: the wall clock jumps and no timer fires.
    vi.setSystemTime(MIDNIGHT + 3_600_000);
    expect(signText()).toBe('2026');
    advance(60_000);
    expect(signText()).toBe('2027');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('runs no timer at all on January 1', () => {
    const { setInterval } = overlayAt(new Date(2027, 0, 1, 12).getTime());
    expect(signText()).toBe('2027');
    expect(setInterval).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('wakes at 60 s before midnight, ticks to midnight, shows the new year, then stops', () => {
    const { setInterval } = overlayAt(MIDNIGHT - 65_000);
    advance(4_000);
    expect(setInterval).not.toHaveBeenCalled();
    advance(1_000);
    expect(setInterval).toHaveBeenCalledWith(expect.any(Function), COUNTDOWN_TICK_MS);
    expect(signText()).toBe('60');
    advance(60_000 + COUNTDOWN_TICK_MS);
    expect(signText()).toBe('2027');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('leaves no timer or listener after unmount during the countdown', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const { unmount } = overlayAt(MIDNIGHT - 30_000);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    const listeners = (spy: typeof add) => spy.mock.calls.filter(([type]) => type === 'visibilitychange').map(([, fn]) => fn);
    expect(listeners(add).length).toBeGreaterThan(0);
    expect(listeners(remove)).toEqual(expect.arrayContaining(listeners(add)));
  });

  it('stops ticking while the document is hidden, and catches up when it shows again', () => {
    overlayAt(MIDNIGHT - 30_000);
    setVisibility('hidden');
    expect(vi.getTimerCount()).toBe(0);
    vi.setSystemTime(MIDNIGHT + 5_000);
    setVisibility('visible');
    expect(signText()).toBe('2027');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('shows the time it is now, not when the menu was covered, in the first frame the menu shows again', () => {
    screens.phase = 'open';
    const { rerender } = overlayAt(MIDNIGHT - 30_000);
    vi.setSystemTime(MIDNIGHT + 5_000);
    const watch = new MutationObserver(() => {});
    watch.observe(document.body, { subtree: true, attributeFilter: ['data-season-year-sign'], attributeOldValue: true });
    screens.phase = 'closed';
    rerender(<SeasonalOverlay><div /></SeasonalOverlay>);
    const earlierTexts = watch.takeRecords().map((record) => record.oldValue);
    watch.disconnect();
    expect(signText()).toBe('2027');
    expect(earlierTexts).toEqual([]);
  });

  it('runs no timer while a screen covers the menu', () => {
    screens.phase = 'open';
    overlayAt(MIDNIGHT - 30_000);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('with reduced motion runs no interval and wakes only at midnight', () => {
    stubReducedMotion();
    const { setInterval } = overlayAt(MIDNIGHT - 30_000);
    expect(signText()).toBe('2026');
    expect(vi.getTimerCount()).toBe(1);
    advance(29_999);
    expect(signText()).toBe('2026');
    advance(1);
    expect(signText()).toBe('2027');
    expect(setInterval).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('the countdown on the sign and the ball', () => {
  it('shows the old year, then the seconds, then the new year, while the ball comes down from 0 to 1', () => {
    overlayAt(MIDNIGHT - 65_000);
    expect([signText(), drop()]).toEqual(['2026', 0]);
    advance(5_000);
    expect([signText(), drop()]).toEqual(['60', 0]);
    const texts = new Set<string>();
    const drops: number[] = [];
    for (let t = 0; t < 60_000; t += COUNTDOWN_TICK_MS) {
      advance(COUNTDOWN_TICK_MS);
      texts.add(signText() ?? '');
      drops.push(drop());
    }
    expect(texts.has('30')).toBe(true);
    expect(texts.has('01')).toBe(true);
    expect(drops.every((d, i) => i === 0 || d > drops[i - 1])).toBe(true);
    expect([signText(), drop()]).toEqual(['2027', 1]);
  });

  it("keeps the tens numeral's bulb elements and their twinkle across two seconds that share it", () => {
    overlayAt(MIDNIGHT - 59_000);
    expect(signText()).toBe('59');
    const before = tensBulbs();
    const delays = before.map((bulb) => bulb.style.animationDelay);
    expect(before.length).toBeGreaterThan(10);
    advance(1_000);
    expect(signText()).toBe('58');
    const after = tensBulbs();
    expect(after).toHaveLength(before.length);
    after.forEach((bulb, i) => expect(bulb).toBe(before[i]));
    expect(after.map((bulb) => bulb.style.animationDelay)).toEqual(delays);
  });

  it('draws the ball and its line in the front layer, under the snowfall, out of the pointer', () => {
    overlayAt(MIDNIGHT - 30_000);
    const front = document.querySelector<HTMLElement>('[data-season-layer="front"]');
    expect(front?.contains(ball())).toBe(true);
    expect(front?.contains(document.querySelector('[data-season-ball-line]'))).toBe(true);
    expect(getComputedStyle(front as HTMLElement).pointerEvents).toBe('none');
  });

  it('with reduced motion shows no seconds and rests the ball at the top on December 31', () => {
    stubReducedMotion();
    overlayAt(MIDNIGHT - 30_000);
    expect([signText(), drop()]).toEqual(['2026', 0]);
  });

  it('with reduced motion shows the new year with the ball on the sign on January 1', () => {
    stubReducedMotion();
    overlayAt(new Date(2027, 0, 1, 12).getTime());
    expect([signText(), drop()]).toEqual(['2027', 1]);
  });
});
