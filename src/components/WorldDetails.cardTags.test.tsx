import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { CardTags } from './WorldDetails';

// jsdom lays nothing out: the tag row reports a size only once `laidOut` is set, and overflows past four chips.
let laidOut = false;
let observed: ResizeObserverCallback | null = null;
const tagRow = (el: Element) => el.classList.contains('flex-wrap');
const overflowing = (el: Element) => el.childElementCount > 5;

beforeEach(() => {
  laidOut = false;
  observed = null;
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) { observed = callback; }
    observe() {}
    disconnect() {}
  });
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) {
    if (!laidOut || !tagRow(this)) return 0;
    return overflowing(this) ? 70 : 44;
  });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    if (!laidOut || !tagRow(this)) return 0;
    return overflowing(this) ? 48 : 44;
  });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => (laidOut ? 159 : 0));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const TAGS = Array.from({ length: 12 }, (_, i) => `tag ${i + 1}`);

describe('CardTags', () => {
  it('fits the chips when the row first gets a width, before the browser can paint', () => {
    render(<CardTags tags={TAGS} />);
    expect(screen.getAllByText(/^tag /)).toHaveLength(12);

    laidOut = true;
    // The observer reports inside the frame, before paint; no act() flush stands between it and the read.
    act(() => {
      observed!([{ contentRect: { width: 159 } } as ResizeObserverEntry], {} as ResizeObserver);
      expect(screen.getAllByText(/^tag /)).toHaveLength(4);
      expect(screen.getByText('(Show More)')).toBeTruthy();
    });
  });
});
