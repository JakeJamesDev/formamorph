import { fireEvent } from '@testing-library/react';

const TRACK = 1000;

/**
 * Holds a Radix slider by its track, with a width and a pointer capture, which jsdom lacks. Places are parts of
 * the track, from 0 to 1. The slider must not unmount during the drag.
 */
export function grabSlider(thumb: HTMLElement) {
  const root = thumb.closest<HTMLElement>('[data-orientation][aria-disabled]')!;
  root.getBoundingClientRect = () => new DOMRect(0, 0, TRACK, 20);
  let held = false;
  root.setPointerCapture = () => { held = true; };
  root.hasPointerCapture = () => held;
  root.releasePointerCapture = () => { held = false; };
  const at = (place: number) => ({ pointerId: 1, button: 0, clientX: place * TRACK, clientY: 10 });
  return {
    press: (place: number) => fireEvent.pointerDown(root, at(place)),
    move: (place: number) => fireEvent.pointerMove(root, at(place)),
    release: (place: number) => fireEvent.pointerUp(root, at(place)),
    cancel: (place: number) => fireEvent.pointerCancel(root, at(place)),
  };
}
