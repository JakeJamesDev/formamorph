import { fireEvent } from '@testing-library/react';

/** Selects the editor row holding `el`, as an author would: a row that is already selected is left alone,
 *  since a click on it deselects. */
export function selectRowOf(el: HTMLElement): void {
  if (!el.closest('[data-editor-row-selected]')) fireEvent.click(el);
}
