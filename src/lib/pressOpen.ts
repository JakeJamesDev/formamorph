import type { PointerEvent as ReactPointerEvent } from 'react';

/** A left mouse press with no ctrl: the press that opens a menu. Touch, pen and keys open on click. */
export function isMenuPress(event: ReactPointerEvent) {
  return event.pointerType === 'mouse' && event.button === 0 && !event.ctrlKey;
}

// What a release over a popup can pick: list rows, menu rows, plain buttons and links.
/* eslint-disable no-restricted-syntax -- CSS selectors, not text */
const PICK_TARGET = '[cmdk-item], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], button, a[href]';
const POPUP = '[data-radix-popper-content-wrapper]';
const DISABLED = ':disabled, [aria-disabled="true"], [data-disabled="true"]';
/* eslint-enable no-restricted-syntax */

/**
 * After a menu opens on press, picks the row the same press is released over. The browser sends the
 * release's click to the common ancestor of trigger and row, so the row never gets one by itself.
 */
export function pickOnRelease(trigger: HTMLElement) {
  const onUp = (event: PointerEvent) => {
    window.removeEventListener('pointerup', onUp, true);
    const target = event.target instanceof Element ? event.target : null;
    if (!target || trigger.contains(target)) return;
    const row = target.closest<HTMLElement>(PICK_TARGET);
    if (!row?.closest(POPUP) || row.matches(DISABLED)) return;
    // Insert menus pick on mousedown to keep the caret; the rest pick on click.
    row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
    row.click();
  };
  window.addEventListener('pointerup', onUp, true);
}
