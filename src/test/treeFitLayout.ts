import { act } from '@testing-library/react';
import { vi } from 'vitest';
import { ROW_GAP } from '@/components/VirtualRowList';

/** A tree row's height; the list's gap adds ROW_GAP. */
export const ROW = 40;
/** Everything in the list's viewport that is not a tree row. */
export const FIXED = 40;
/** The frame a group body draws around its rows, on top of them. */
export const FRAME = 20;

/** The list viewport's height. */
export const treeLayout = { available: 1000 };

export const isViewport = (el: Element | null) => !!el?.hasAttribute('data-radix-scroll-area-viewport');
/** Rows plus the gap, and a frame per body, the body itself included. */
const blockHeight = (el: Element, self: number) => (
  el.querySelectorAll('[data-tree-row]').length * (ROW + ROW_GAP) + (el.querySelectorAll('[data-tree-body]').length + self) * FRAME
);

/** Lays out every List Editor tree as jsdom cannot: fixed row, body and viewport heights. */
export function mockTreeLayout() {
  treeLayout.available = 1000;
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function height(this: HTMLElement) {
    if (this.hasAttribute('data-tree-row')) return ROW;
    if (this.hasAttribute('data-tree-body')) return blockHeight(this, 1);
    if (!isViewport(this.parentElement)) return 0;
    return this.querySelector('[data-tree-row]') ? FIXED + blockHeight(this, 0) : 0;
  });
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function height(this: Element) {
    return isViewport(this) && this.querySelector('[data-tree-row]') ? treeLayout.available : 0;
  });
}

/** Resizes the window to a new list height. */
export function resizeTreeList(height: number) {
  treeLayout.available = height;
  act(() => { window.dispatchEvent(new Event('resize')); });
}

/** The ids of the tree rows the list shows, in order. */
export const shownTreeRows = () => [...document.querySelectorAll<HTMLElement>('[data-tree-row]')].map((row) => row.dataset.treeRow ?? '');
