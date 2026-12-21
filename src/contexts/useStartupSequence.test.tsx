import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStartupSequence, type RestoreFacts } from './useStartupSequence';

const settled: RestoreFacts = { unknown: false, mergePending: false, due: false, restoring: false };

const startup = (restore: Partial<RestoreFacts & { ageGateOpen: boolean }>) => {
  const { result, rerender } = renderHook(({ ageGateOpen = false, ...facts }: typeof restore) => useStartupSequence({
    introActive: false,
    introSeenAtLaunch: false,
    menuShowing: true,
    ageGateOpen,
    aiGateOpen: false,
    ai: { reachable: true, mode: 'custom' },
    requestGate: () => {},
    restore: { ...settled, ...facts },
    devFirstRun: false,
  }), { initialProps: restore });
  return { result, rerender, wait: (ms: number) => { act(() => { vi.advanceTimersByTime(ms); }); } };
};

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => { vi.useRealTimers(); });

/** The longest gap Windows still counts as a double click, at its default setting. */
const DOUBLE_CLICK_MS = 500;

describe('the restore offer in the startup order', () => {
  it('holds the next step while the offer is unknown, open, or being restored from', () => {
    const { result, rerender } = startup({ unknown: true });
    expect(result.current).toMatchObject({ restoreOfferOpen: false, firstRunOpen: false, posterHeld: true, tutorialHeld: true });
    rerender({ due: true });
    expect(result.current).toMatchObject({ restoreOfferOpen: true, firstRunOpen: false });
    rerender({ restoring: true });
    expect(result.current).toMatchObject({ restoreOfferOpen: false, firstRunOpen: false });
  });

  it('keeps the next step away from the second click of a double click on the offer', () => {
    const { result, rerender, wait } = startup({ due: true });
    rerender({});
    expect(result.current).toMatchObject({ restoreOfferOpen: false, firstRunOpen: false });
    wait(DOUBLE_CLICK_MS);
    expect(result.current.firstRunOpen).toBe(false);
    wait(DOUBLE_CLICK_MS);
    expect(result.current.firstRunOpen).toBe(true);
  });

  it('waits for the profile merge offer, and for the double click that declined it', () => {
    const { result, rerender, wait } = startup({ mergePending: true, due: true });
    expect(result.current).toMatchObject({ restoreOfferOpen: false, firstRunOpen: false });
    rerender({ due: true });
    wait(DOUBLE_CLICK_MS);
    expect(result.current.restoreOfferOpen).toBe(false);
    wait(DOUBLE_CLICK_MS);
    expect(result.current.restoreOfferOpen).toBe(true);
  });

  it('holds the merge offer and the restore offer through the age gate and the double click that answered it', () => {
    const { result, rerender, wait } = startup({ ageGateOpen: true, due: true });
    expect(result.current).toMatchObject({ mergeHeld: true, restoreOfferOpen: false });
    rerender({ due: true });
    wait(DOUBLE_CLICK_MS);
    expect(result.current).toMatchObject({ mergeHeld: true, restoreOfferOpen: false });
    wait(DOUBLE_CLICK_MS);
    expect(result.current).toMatchObject({ mergeHeld: false, restoreOfferOpen: true });
  });

  it('holds the first step for a merge offer with nothing to restore', () => {
    const { result, rerender, wait } = startup({ mergePending: true });
    expect(result.current.firstRunOpen).toBe(false);
    rerender({});
    wait(DOUBLE_CLICK_MS * 2);
    expect(result.current.firstRunOpen).toBe(true);
  });

  it('does not delay the first step when there is nothing to offer', () => {
    expect(startup({}).result.current.firstRunOpen).toBe(true);
  });
});
