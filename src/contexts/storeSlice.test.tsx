import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createSliceStore } from '@/lib/sliceStore';
import { useStoreSlice } from '@/contexts/storeSlice';

interface State { left: number; right: number }

/** Two readers of two slices of one real slice store, each counting its renders. */
function mountReaders() {
  const store = createSliceStore<State>({ left: 0, right: 0 });
  const renders = { left: 0, right: 0 };
  const seen = { left: 0, right: 0 };
  function Reader({ slice }: { slice: keyof State }) {
    renders[slice] += 1;
    seen[slice] = useStoreSlice(store, slice) as number;
    return null;
  }
  render(<><Reader slice="left" /><Reader slice="right" /></>);
  const reset = () => { renders.left = 0; renders.right = 0; };
  reset();
  return { store, renders, seen, reset };
}

describe('useStoreSlice renders', () => {
  it('renders the reader once on its first write after mount and never the other reader', () => {
    const { store, renders, seen } = mountReaders();
    act(() => store.set('left', 1));
    expect(renders).toEqual({ left: 1, right: 0 });
    expect(seen.left).toBe(1);
  });

  it('renders once per write over repeated writes to one slice, one act each', () => {
    const { store, renders, seen, reset } = mountReaders();
    for (let n = 1; n <= 3; n += 1) {
      reset();
      act(() => store.set('left', n));
      expect(renders).toEqual({ left: 1, right: 0 });
      expect(seen.left).toBe(n);
    }
  });

  it('renders each reader once on alternating writes and never on the other slice', () => {
    const { store, renders, seen, reset } = mountReaders();
    for (let n = 1; n <= 3; n += 1) {
      reset();
      act(() => store.set('left', n));
      expect(renders).toEqual({ left: 1, right: 0 });
      reset();
      act(() => store.set('right', n));
      expect(renders).toEqual({ left: 0, right: 1 });
    }
    expect(seen).toEqual({ left: 3, right: 3 });
  });

  it('renders once for several writes to one slice in one batch, and shows the last', () => {
    const { store, renders, seen } = mountReaders();
    act(() => { store.set('left', 1); store.set('left', 2); });
    expect(renders).toEqual({ left: 1, right: 0 });
    expect(seen.left).toBe(2);
  });

  it('renders nothing for a value that draws the same, and reads it at the next render', () => {
    const store = createSliceStore<State>({ left: 0, right: 0 });
    let renders = 0;
    let seen = 0;
    const sameTen = (a: number, b: number) => Math.floor(a / 10) === Math.floor(b / 10);
    function Reader() {
      renders += 1;
      seen = useStoreSlice(store, 'left', sameTen) as number;
      return null;
    }
    const { rerender } = render(<Reader />);
    renders = 0;
    act(() => store.set('left', 1));
    expect(renders).toBe(0);
    rerender(<Reader />);
    expect(seen).toBe(1);
  });

  it('schedules the render and never renders inside the write', () => {
    const { store, renders } = mountReaders();
    // Outside act, React defers the render: it must not have run when the write returns.
    const prev = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
    try {
      store.set('left', 1);
      expect(renders.left).toBe(0);
    } finally {
      (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = prev;
    }
  });
});

describe('useStoreSlice with a key that changes', () => {
  it("returns the new key's value in the same render", () => {
    const store = createSliceStore<State>({ left: 1, right: 2 });
    const seen: [keyof State, number][] = [];
    function Reader({ slice }: { slice: keyof State }) {
      seen.push([slice, useStoreSlice(store, slice) as number]);
      return null;
    }
    const view = render(<Reader slice="left" />);
    view.rerender(<Reader slice="right" />);
    expect(seen).toEqual([['left', 1], ['right', 2]]);
  });
});
