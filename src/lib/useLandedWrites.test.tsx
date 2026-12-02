import { act, renderHook } from '@testing-library/react';
import { useRef, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { useLandedWrites } from './useLandedWrites';

/** A value written through queued updaters, and the ref a render leaves for later reads. */
function useWritten() {
  const [value, setValue] = useState(0);
  const ref = useRef(value);
  ref.current = value;
  return { ref, add: (n: number) => setValue((prev) => prev + n), wait: useLandedWrites() };
}

describe('useLandedWrites', () => {
  it('resolves once a render holds the writes queued before each wait', async () => {
    const { result } = renderHook(() => useWritten());
    const { ref, add, wait } = result.current;
    const reads: number[] = [];
    let waits: Promise<void>[] = [];
    act(() => {
      add(1);
      waits = [wait().then(() => { reads.push(ref.current); })];
      add(10);
      waits.push(wait().then(() => { reads.push(ref.current); }));
      expect(ref.current).toBe(0);
    });
    await Promise.all(waits);
    act(() => {
      add(100);
      waits = [wait().then(() => { reads.push(ref.current); })];
    });
    await Promise.all(waits);
    expect(reads).toEqual([11, 11, 111]);
  });

  it('resolves a pending wait on unmount, and a later one at once', async () => {
    const { result, unmount } = renderHook(() => useWritten());
    const { wait } = result.current;
    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = wait();
      unmount();
    });
    await expect(pending).resolves.toBeUndefined();
    await expect(wait()).resolves.toBeUndefined();
  });
});
