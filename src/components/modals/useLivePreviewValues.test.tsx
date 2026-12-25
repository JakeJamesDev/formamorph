import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useLivePreviewValues } from '@/components/modals/useLivePreviewValues';
import type { TokenValues } from '@/lib/promptValues';

/** A source of values with a subscription, as the game view lends Settings. */
const source = (first: TokenValues) => {
  let current = first;
  const listeners = new Set<() => void>();
  return {
    read: () => current,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    set: (next: TokenValues) => { current = next; listeners.forEach((listener) => listener()); },
    listening: () => listeners.size,
  };
};

describe('useLivePreviewValues', () => {
  it('follows the source while it is live', () => {
    const src = source({ time: 'Dawn' });
    const { result } = renderHook(() => useLivePreviewValues(src.read, src.subscribe, true));
    expect(result.current).toEqual({ time: 'Dawn' });
    act(() => src.set({ time: 'Dusk' }));
    expect(result.current).toEqual({ time: 'Dusk' });
  });

  it('listens to nothing while the preview is not on show, and catches up when it shows', () => {
    const src = source({ time: 'Dawn' });
    const { result, rerender } = renderHook(({ live }) => useLivePreviewValues(src.read, src.subscribe, live), { initialProps: { live: false } });
    expect(src.listening()).toBe(0);
    expect(result.current).toBeUndefined();
    act(() => src.set({ time: 'Dusk' }));
    rerender({ live: true });
    expect(result.current).toEqual({ time: 'Dusk' });
    expect(src.listening()).toBe(1);
    rerender({ live: false });
    expect(src.listening()).toBe(0);
  });

  it('keeps the same object while the values stay equal', () => {
    const src = source({ time: 'Dawn' });
    const { result } = renderHook(() => useLivePreviewValues(src.read, src.subscribe, true));
    const first = result.current;
    act(() => src.set({ time: 'Dawn' }));
    expect(result.current).toBe(first);
  });

  it('holds a lookup as a value rather than calling it', () => {
    const lookup = (key: string) => (key === 'time' ? 'Dawn' : undefined);
    const src = source(lookup);
    const { result } = renderHook(() => useLivePreviewValues(src.read, src.subscribe, true));
    expect(result.current).toBe(lookup);
    const next = (key: string) => (key === 'time' ? 'Dusk' : undefined);
    act(() => src.set(next));
    expect(result.current).toBe(next);
  });

  it('returns nothing without a source', () => {
    const { result } = renderHook(() => useLivePreviewValues(undefined, undefined, true));
    expect(result.current).toBeUndefined();
  });
});
