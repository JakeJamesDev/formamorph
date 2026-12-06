import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { isMenuPress } from '@/lib/pressOpen';

// The menu openings that a control asked for, which a text selection never overrides.
const requested = new WeakSet<Event>();

/**
 * Opens the bubble menu around `el`, anchored at its bottom-left corner, as a right-click there would. From
 * the bottom-right corner, the menu opens leftward with its right edge on the control.
 */
// eslint-disable-next-line no-restricted-syntax -- a corner id
export function openBubbleMenu(el: HTMLElement, corner: 'left' | 'right' = 'left') {
  const bounds = el.getBoundingClientRect();
  // eslint-disable-next-line i18next/no-literal-string -- a DOM event name
  const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: corner === 'left' ? bounds.left : bounds.right, clientY: bounds.bottom });
  requested.add(event);
  el.dispatchEvent(event);
}

type Corner = 'left' | 'right' | ((el: HTMLElement) => 'left' | 'right');

// Buttons whose menu a mouse press just opened; the click that press's release fires must not open it again.
const pressOpened = new WeakSet<HTMLElement>();

/** Props for a button that opens a bubble menu: on a mouse press, so press-drag-release picks; else on click. */
// eslint-disable-next-line no-restricted-syntax -- a corner id
export function bubbleMenuButtonProps(corner: Corner = 'left') {
  const open = (el: HTMLElement) => openBubbleMenu(el, typeof corner === 'function' ? corner(el) : corner);
  return {
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      pressOpened.delete(event.currentTarget);
      if (!isMenuPress(event)) return;
      event.preventDefault();
      pressOpened.add(event.currentTarget);
      open(event.currentTarget);
    },
    // A mouse click counts from 1; a key's click is 0.
    onClick: (event: ReactMouseEvent<HTMLElement>) => {
      if (pressOpened.delete(event.currentTarget) && event.detail > 0) return;
      open(event.currentTarget);
    },
  };
}

/** Whether `event` came from `openBubbleMenu`, not from the player's own right-click. */
export function isRequestedOpen(event: Event) {
  return requested.has(event);
}
