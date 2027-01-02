import { describe, expect, it } from 'vitest';
import { emptyGameView } from '@/lib/gameViewState';
import { runKeys, runRows, viewKeys, viewRows } from '@/test/viewLifetimeMap';
import { createRunControl } from './runControl';
import type { RunHandleLifetimes, ViewValueLifetimes } from './viewLifetimes';

describe('view lifetimes', () => {
  it('gives every value and handle a filled value that differs from its default', () => {
    const view = emptyGameView();
    for (const key of viewKeys()) expect(viewRows()[key][1], key).not.toEqual(view[key]);
    const handles = createRunControl();
    for (const key of runKeys()) expect(runRows()[key][1], key).not.toEqual(handles[key].current);
    // Every handle but the outside actions queue has a row.
    expect([...runKeys(), 'outsideActions'].sort()).toEqual(Object.keys(handles).sort());
    expect(viewKeys().sort()).toEqual(Object.keys(view).sort());
  });

  it('rejects a value or a handle with no lifetime', () => {
    // @ts-expect-error -- a view value without a lifetime must not type
    const value: ViewValueLifetimes = {} as Omit<ViewValueLifetimes, 'userPage'>;
    // @ts-expect-error -- a run handle without a lifetime must not type
    const handle: RunHandleLifetimes = {} as Omit<RunHandleLifetimes, 'tellTurn'>;
    // The typecheck is the guard; this only reads both names.
    expect([value, handle]).toEqual([{}, {}]);
  });
});
